import { useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createBooking } from '../../api/bookings.js';
import { formatMinorToInr } from '../../utils/money.js';
import { EventArtwork } from '../../components/EventArtwork.jsx';
import {
  admissionNotice,
  eventDescriptionLabel,
  eventNameLabel,
  hasSimulatedInventory,
} from '../../utils/event-copy.js';

function bookingErrorMessage(error) {
  if (error?.code === 'INSUFFICIENT_SEATS')
    return 'Someone just took those seats. Refresh availability and try again.';
  if (error?.code === 'EVENT_STARTED') return 'This event has started, so booking is closed.';
  if (error?.code === 'RATE_LIMITED' || error?.status === 429)
    return 'Too many requests. Please wait a moment and try again.';
  if (error instanceof TypeError || !error?.status)
    return 'A network problem interrupted your booking.';
  return 'We could not complete your booking. Please try again.';
}

function newIdempotencyKey() {
  return globalThis.crypto.randomUUID();
}

export function BookingDialog({ event, onClose, preview = false }) {
  const maxTickets = Math.min(10, event.availableSeats);
  const [tickets, setTickets] = useState(1);
  const [idempotencyKey, setIdempotencyKey] = useState(newIdempotencyKey);
  const [feedback, setFeedback] = useState(null);
  const [choosingTickets, setChoosingTickets] = useState(!preview);
  const dialogRef = useRef(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    const previousFocus = document.activeElement;
    const dialog = dialogRef.current;
    const firstControl = dialog?.querySelector('input, button');
    firstControl?.focus();

    function handleKeyDown(keyboardEvent) {
      if (keyboardEvent.key === 'Escape') {
        keyboardEvent.preventDefault();
        onClose();
        return;
      }
      if (keyboardEvent.key !== 'Tab' || !dialog) return;
      const controls = [...dialog.querySelectorAll('button:not(:disabled), input:not(:disabled)')];
      if (controls.length === 0) return;
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (keyboardEvent.shiftKey && document.activeElement === first) {
        keyboardEvent.preventDefault();
        last.focus();
      } else if (!keyboardEvent.shiftKey && document.activeElement === last) {
        keyboardEvent.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      previousFocus?.focus?.();
    };
  }, [onClose]);

  const mutation = useMutation({
    mutationFn: () => createBooking(event.id, tickets, idempotencyKey),
    onSuccess: async (booking) => {
      setFeedback({ kind: 'success', booking });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['events'] }),
        queryClient.invalidateQueries({ queryKey: ['my-bookings'] }),
      ]);
    },
    onError: (error) => {
      if (error?.code === 'INSUFFICIENT_SEATS') {
        queryClient.invalidateQueries({ queryKey: ['events'] });
      }
      setFeedback({ kind: 'error', message: bookingErrorMessage(error) });
    },
  });

  function updateTickets(value) {
    const parsed = Number(value);
    const next = Number.isFinite(parsed)
      ? Math.max(1, Math.min(maxTickets, Math.trunc(parsed)))
      : 1;
    if (next === tickets) return;
    setTickets(next);
    setIdempotencyKey(newIdempotencyKey());
    setFeedback(null);
    mutation.reset();
  }

  const booking = feedback?.booking;
  const name = eventNameLabel(event.name);
  const description = eventDescriptionLabel(event.description);
  const started = Date.parse(event.startsAt) <= Date.now();
  const canBook = maxTickets > 0 && !started;
  const detailsOnly = !choosingTickets || (!canBook && !booking && !mutation.isPending);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 sm:items-center sm:p-4"
      onMouseDown={(mouseEvent) => {
        if (mouseEvent.target === mouseEvent.currentTarget) onClose();
      }}
    >
      <section
        aria-labelledby="booking-dialog-title"
        aria-modal="true"
        className="max-h-[90vh] w-full overflow-y-auto rounded-t-3xl bg-white p-6 shadow-2xl sm:max-w-lg sm:rounded-3xl"
        ref={dialogRef}
        role="dialog"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.18em] text-fuchsia-700">
              Reserve your place
            </p>
            <h2 className="mt-2 text-2xl font-black text-slate-950" id="booking-dialog-title">
              {detailsOnly ? name : `Book ${name}`}
            </h2>
          </div>
          <button
            aria-label="Close booking dialog"
            className="rounded-full px-3 py-2 text-xl text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-fuchsia-700"
            onClick={onClose}
            type="button"
          >
            ×
          </button>
        </div>

        <EventArtwork event={event} className="booking-event-photo" eager />
        {hasSimulatedInventory(event) && (
          <p className="admission-notice" role="note">
            {admissionNotice}
          </p>
        )}
        {detailsOnly ? (
          <div className="mt-4 space-y-3 text-sm">
            {event.venue && <p className="font-bold">{event.venue}</p>}
            {event.startsAt && (
              <p>
                {new Date(event.startsAt).toLocaleString(undefined, {
                  dateStyle: 'full',
                  timeStyle: 'short',
                })}
              </p>
            )}
            {description && <p className="text-slate-600">{description}</p>}
            <p>
              {started
                ? 'This event has started'
                : canBook
                  ? `${event.availableSeats} seats available`
                  : 'Sold out'}
            </p>
            <p>
              <strong>{formatMinorToInr(event.unitPriceMinor)}</strong> per ticket
            </p>
            {canBook && (
              <button
                className="primary-button"
                type="button"
                onClick={() => {
                  setChoosingTickets(true);
                  dialogRef.current?.querySelector('button')?.focus();
                }}
              >
                Choose tickets
              </button>
            )}
          </div>
        ) : !booking ? (
          <>
            <p className="mt-3 text-sm text-slate-600">
              {event.availableSeats} seats currently available
            </p>
            <label
              className="mt-6 block text-sm font-bold text-slate-800"
              htmlFor="booking-tickets"
            >
              Tickets
            </label>
            <div className="mt-2 flex items-center gap-3">
              <button
                aria-label="Decrease tickets"
                className="h-11 w-11 rounded-full border border-slate-300 text-xl font-bold disabled:opacity-40"
                disabled={tickets <= 1 || mutation.isPending}
                onClick={() => updateTickets(tickets - 1)}
                type="button"
              >
                −
              </button>
              <input
                className="h-11 w-20 rounded-xl border border-slate-300 text-center text-lg font-bold focus-visible:outline-2 focus-visible:outline-fuchsia-700"
                id="booking-tickets"
                max={maxTickets}
                min="1"
                onChange={(changeEvent) => updateTickets(changeEvent.target.value)}
                type="number"
                value={tickets}
              />
              <button
                aria-label="Increase tickets"
                className="h-11 w-11 rounded-full border border-slate-300 text-xl font-bold disabled:opacity-40"
                disabled={tickets >= maxTickets || mutation.isPending}
                onClick={() => updateTickets(tickets + 1)}
                type="button"
              >
                +
              </button>
            </div>
            <div className="mt-6 flex items-center justify-between rounded-2xl bg-slate-50 p-4">
              <span className="font-semibold text-slate-700">Total</span>
              <strong aria-live="polite" className="text-xl font-black text-slate-950">
                {formatMinorToInr(event.unitPriceMinor * tickets)}
              </strong>
            </div>
            {feedback?.kind === 'error' && (
              <div
                aria-live="polite"
                className="mt-4 rounded-xl bg-rose-50 p-4 text-sm font-semibold text-rose-900"
                role="alert"
              >
                <p>{feedback.message}</p>
                <button
                  className="mt-3 rounded-full border border-rose-300 px-4 py-2 font-bold focus-visible:outline-2 focus-visible:outline-rose-700"
                  onClick={() => mutation.mutate()}
                  type="button"
                >
                  Retry
                </button>
              </div>
            )}
            <button
              className="mt-6 w-full rounded-full bg-fuchsia-700 px-5 py-3 font-bold text-white hover:bg-fuchsia-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fuchsia-700 disabled:opacity-60"
              disabled={mutation.isPending}
              onClick={() => mutation.mutate()}
              type="button"
            >
              {mutation.isPending ? 'Booking…' : 'Confirm booking'}
            </button>
          </>
        ) : (
          <div
            aria-live="polite"
            className="mt-6 rounded-2xl bg-emerald-50 p-5 text-emerald-950"
            role="status"
          >
            <h3 className="text-lg font-black">Booking confirmed</h3>
            <p className="mt-2">
              {booking.tickets} tickets for {eventNameLabel(booking.eventName || event.name)}
            </p>
            <p className="font-bold">{formatMinorToInr(booking.totalPriceMinor)}</p>
            <p className="mt-1 text-sm">Booking ID: {booking.id}</p>
            <button
              className="mt-4 rounded-full bg-emerald-800 px-5 py-2.5 font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
              onClick={onClose}
              type="button"
            >
              Done
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

BookingDialog.propTypes = {
  event: PropTypes.shape({
    id: PropTypes.string.isRequired,
    name: PropTypes.string.isRequired,
    eventCode: PropTypes.string,
    category: PropTypes.string,
    venue: PropTypes.string,
    description: PropTypes.string,
    startsAt: PropTypes.string,
    availableSeats: PropTypes.number.isRequired,
    unitPriceMinor: PropTypes.number.isRequired,
  }).isRequired,
  onClose: PropTypes.func.isRequired,
  preview: PropTypes.bool,
};
