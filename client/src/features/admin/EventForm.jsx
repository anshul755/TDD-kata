import { useState } from 'react';
import PropTypes from 'prop-types';
import { rupeesToPaise } from '../../utils/money.js';
import {
  eventCodeLabel,
  eventCodePrefix,
  eventDescriptionLabel,
  eventNameLabel,
} from '../../utils/event-copy.js';

function localDateTimeValue(isoValue) {
  if (!isoValue) return '';
  const date = new Date(isoValue);
  if (Number.isNaN(date.getTime())) return '';
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return localDate.toISOString().slice(0, 16);
}

function validate(values, isEdit, maxCodeLength) {
  const errors = {};
  const code = values.eventCode.trim();
  if (!code) errors.eventCode = 'Event code is required.';
  else if (!/^[A-Za-z0-9_-]{3,}$/.test(code) || code.length > maxCodeLength) {
    errors.eventCode = `Use 3 to ${maxCodeLength} letters, numbers, hyphens, or underscores.`;
  }
  if (!values.name.trim()) errors.name = 'Name is required.';
  if (!values.venue.trim()) errors.venue = 'Venue is required.';
  if (!values.category.trim()) errors.category = 'Category is required.';

  const startsAt = new Date(values.startsAt);
  if (!values.startsAt || Number.isNaN(startsAt.getTime()))
    errors.startsAt = 'A valid start date is required.';
  else if (startsAt.getTime() <= Date.now()) errors.startsAt = 'Start time must be in the future.';

  const price = rupeesToPaise(values.price);
  if (price === null) errors.price = 'Enter a price with no more than 2 decimal places.';
  else if (price > 1_000_000_000) errors.price = 'Price exceeds the maximum allowed amount.';

  if (!isEdit) {
    const capacity = Number(values.capacity);
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 100_000) {
      errors.capacity = 'Capacity must be a whole number from 1 to 100000.';
    }
  }
  return errors;
}

function initialValues(event) {
  return {
    eventCode: eventCodeLabel(event?.eventCode),
    name: eventNameLabel(event?.name),
    description: eventDescriptionLabel(event?.description),
    venue: event?.venue || '',
    category: event?.category || '',
    startsAt: localDateTimeValue(event?.startsAt),
    price: event ? (event.unitPriceMinor / 100).toFixed(2) : '',
    capacity: event ? String(event.capacity) : '',
  };
}

export function EventForm({ event, onSubmit, onCancel, isPending = false, apiError }) {
  const isEdit = Boolean(event);
  const codePrefix = eventCodePrefix(event?.eventCode);
  const maxCodeLength = 30 - codePrefix.length;
  const [values, setValues] = useState(() => initialValues(event));
  const [errors, setErrors] = useState({});

  function updateField(field, value) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function handleSubmit(submitEvent) {
    submitEvent.preventDefault();
    const validationErrors = validate(values, isEdit, maxCodeLength);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length) return;

    const payload = {
      eventCode: codePrefix + values.eventCode.trim().toUpperCase(),
      name: values.name.trim(),
      description: values.description.trim(),
      venue: values.venue.trim(),
      category: values.category.trim(),
      startsAt: new Date(values.startsAt).toISOString(),
      unitPriceMinor: rupeesToPaise(values.price),
    };
    if (!isEdit) payload.capacity = Number(values.capacity);
    onSubmit(payload);
  }

  const fieldError = (field) =>
    errors[field] ||
    (field === 'eventCode' && apiError?.code === 'EVENT_CODE_TAKEN'
      ? apiError.message || 'This event code is already in use.'
      : '');
  const errorText = (field) =>
    fieldError(field) ? (
      <span className="mt-1 block text-sm font-medium text-rose-700" id={`${field}-error`}>
        {fieldError(field)}
      </span>
    ) : null;
  const inputClass = (field) =>
    `mt-1 w-full rounded-xl border px-3 py-2.5 focus-visible:outline-2 focus-visible:outline-fuchsia-700 ${fieldError(field) ? 'border-rose-500' : 'border-slate-300'}`;

  return (
    <form
      className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
      noValidate
      onSubmit={handleSubmit}
    >
      <h2 className="text-xl font-black text-slate-950">
        {isEdit ? 'Edit event' : 'Create event'}
      </h2>
      {apiError && apiError.code !== 'EVENT_CODE_TAKEN' && (
        <p className="rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-800" role="alert">
          {apiError.code === 'EVENT_HAS_BOOKINGS'
            ? 'Start time cannot change because this event has bookings.'
            : apiError.code === 'CAPACITY_BELOW_SOLD'
              ? 'Capacity cannot be lower than tickets already sold.'
              : apiError.message || 'The event could not be saved.'}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-semibold text-slate-700">
          Event code
          <input
            aria-invalid={Boolean(fieldError('eventCode'))}
            aria-describedby={fieldError('eventCode') ? 'eventCode-error' : undefined}
            className={inputClass('eventCode')}
            maxLength={maxCodeLength}
            onChange={(e) => updateField('eventCode', e.target.value)}
            required
            value={values.eventCode}
          />
          {errorText('eventCode')}
        </label>
        <label className="text-sm font-semibold text-slate-700">
          Name
          <input
            aria-invalid={Boolean(fieldError('name'))}
            className={inputClass('name')}
            onChange={(e) => updateField('name', e.target.value)}
            required
            value={values.name}
          />
          {errorText('name')}
        </label>
        <label className="text-sm font-semibold text-slate-700">
          Venue
          <input
            aria-invalid={Boolean(fieldError('venue'))}
            className={inputClass('venue')}
            onChange={(e) => updateField('venue', e.target.value)}
            required
            value={values.venue}
          />
          {errorText('venue')}
        </label>
        <label className="text-sm font-semibold text-slate-700">
          Category
          <input
            aria-invalid={Boolean(fieldError('category'))}
            className={inputClass('category')}
            onChange={(e) => updateField('category', e.target.value)}
            required
            value={values.category}
          />
          {errorText('category')}
        </label>
        <label className="text-sm font-semibold text-slate-700">
          Starts at
          <input
            aria-invalid={Boolean(fieldError('startsAt'))}
            className={inputClass('startsAt')}
            onChange={(e) => updateField('startsAt', e.target.value)}
            required
            type="datetime-local"
            value={values.startsAt}
          />
          {errorText('startsAt')}
        </label>
        <label className="text-sm font-semibold text-slate-700">
          Price in rupees
          <input
            aria-invalid={Boolean(fieldError('price'))}
            className={inputClass('price')}
            min="0"
            onChange={(e) => updateField('price', e.target.value)}
            required
            step="0.01"
            type="number"
            value={values.price}
          />
          {errorText('price')}
        </label>
        {!isEdit && (
          <label className="text-sm font-semibold text-slate-700">
            Capacity
            <input
              aria-invalid={Boolean(fieldError('capacity'))}
              className={inputClass('capacity')}
              max="100000"
              min="1"
              onChange={(e) => updateField('capacity', e.target.value)}
              required
              step="1"
              type="number"
              value={values.capacity}
            />
            {errorText('capacity')}
          </label>
        )}
        <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
          Description
          <textarea
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 focus-visible:outline-2 focus-visible:outline-fuchsia-700"
            onChange={(e) => updateField('description', e.target.value)}
            rows="3"
            value={values.description}
          />
        </label>
      </div>
      <div className="flex flex-wrap gap-3">
        <button
          className="rounded-full bg-fuchsia-700 px-5 py-2.5 font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fuchsia-700 disabled:opacity-50"
          disabled={isPending}
          type="submit"
        >
          {isPending ? 'Saving…' : isEdit ? 'Save event' : 'Create event'}
        </button>
        {onCancel && (
          <button
            className="rounded-full border border-slate-300 px-5 py-2.5 font-bold focus-visible:outline-2 focus-visible:outline-fuchsia-700"
            onClick={onCancel}
            type="button"
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

EventForm.propTypes = {
  event: PropTypes.shape({
    eventCode: PropTypes.string,
    name: PropTypes.string,
    description: PropTypes.string,
    venue: PropTypes.string,
    category: PropTypes.string,
    startsAt: PropTypes.string,
    unitPriceMinor: PropTypes.number,
    capacity: PropTypes.number,
  }),
  onSubmit: PropTypes.func.isRequired,
  onCancel: PropTypes.func,
  isPending: PropTypes.bool,
  apiError: PropTypes.shape({ code: PropTypes.string, message: PropTypes.string }),
};
