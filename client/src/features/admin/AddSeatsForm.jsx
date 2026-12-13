import { useState } from 'react';
import PropTypes from 'prop-types';

export function AddSeatsForm({ eventName, onSubmit, onCancel, isPending = false, apiError }) {
  const [seats, setSeats] = useState('');
  const [error, setError] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    const count = Number(seats);
    if (!Number.isInteger(count) || count < 1 || count > 10_000) {
      setError('Enter a whole number of at least 1 (up to 10000).');
      return;
    }
    setError('');
    onSubmit(count);
  }

  return (
    <form
      className="mt-3 rounded-2xl border border-slate-200 bg-slate-50 p-4"
      noValidate
      onSubmit={handleSubmit}
    >
      <h3 className="font-bold text-slate-900">Add seats · {eventName}</h3>
      <label className="mt-3 block text-sm font-semibold text-slate-700">
        Seats to add
        <input
          aria-invalid={Boolean(error)}
          className={`form-input mt-1 w-full rounded-xl border px-3 py-2 ${error ? 'is-invalid border-rose-500' : 'border-slate-300'}`}
          max="10000"
          min="1"
          onChange={(e) => {
            setSeats(e.target.value);
            setError('');
          }}
          required
          step="1"
          type="number"
          value={seats}
        />
      </label>
      {(error || apiError) && (
        <p className="form-field-error mt-2" role="alert">
          {error || apiError.message || 'Could not add seats.'}
        </p>
      )}
      <div className="mt-3 flex gap-2">
        <button
          className="rounded-full bg-fuchsia-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
          disabled={isPending}
          type="submit"
        >
          Add seats
        </button>
        <button
          className="rounded-full border border-slate-300 px-4 py-2 text-sm font-bold"
          onClick={onCancel}
          type="button"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

AddSeatsForm.propTypes = {
  eventName: PropTypes.string.isRequired,
  onSubmit: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
  isPending: PropTypes.bool,
  apiError: PropTypes.shape({ message: PropTypes.string }),
};
