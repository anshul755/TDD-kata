import PropTypes from 'prop-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { cancelBooking, listMyBookings } from '../../api/bookings.js';
import { formatMinorToInr } from '../../utils/money.js';
import { EventArtwork } from '../../components/EventArtwork.jsx';
import { eventCodeLabel, eventNameLabel } from '../../utils/event-copy.js';

function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(value),
  );
}

function cancellationMessage(error) {
  if (error?.code === 'EVENT_STARTED')
    return 'This event has started and can no longer be cancelled.';
  if (error?.code === 'ALREADY_CANCELLED')
    return 'This booking was already cancelled. Your bookings have been refreshed.';
  if (error?.code === 'NOT_BOOKING_OWNER') return 'You cannot cancel this booking.';
  if (error instanceof TypeError || !error?.status)
    return 'A network problem interrupted cancellation. Please try again.';
  return 'We could not cancel this booking. Please try again.';
}

function BookingCard({ booking, onCancel }) {
  const name = eventNameLabel(booking.eventName);
  const canCancel = booking.status === 'confirmed' && Date.parse(booking.startsAt) > Date.now();

  return (
    <article
      aria-label={`${name} booking`}
      className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <EventArtwork event={booking} className="event-list-photo" />
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-slate-950">{name}</h2>
          <p className="mt-1 text-xs font-bold uppercase tracking-wider text-slate-500">
            {eventCodeLabel(booking.eventCode)}
          </p>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-xs font-bold ${booking.status === 'confirmed' ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-700'}`}
        >
          {booking.status === 'confirmed' ? 'Confirmed' : 'Cancelled'}
        </span>
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-4 text-sm">
        <div>
          <dt className="text-slate-500">Event date</dt>
          <dd className="mt-1 font-semibold">{formatDate(booking.startsAt)}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Tickets</dt>
          <dd className="mt-1 font-semibold">{booking.tickets}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Total</dt>
          <dd className="mt-1 font-semibold">{formatMinorToInr(booking.totalPriceMinor)}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Booked at</dt>
          <dd className="mt-1 font-semibold">{formatDate(booking.bookedAt)}</dd>
        </div>
        {booking.status === 'cancelled' && booking.cancelledAt && (
          <div>
            <dt className="text-slate-500">Cancelled at</dt>
            <dd className="mt-1 font-semibold">{formatDate(booking.cancelledAt)}</dd>
          </div>
        )}
      </dl>
      {canCancel && (
        <button
          aria-label={`Cancel booking for ${name}`}
          className="mt-5 min-h-11 rounded-full border border-rose-300 px-5 py-2.5 text-sm font-bold text-rose-800 hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700"
          onClick={() => onCancel(booking)}
          type="button"
        >
          Cancel booking
        </button>
      )}
    </article>
  );
}

BookingCard.propTypes = {
  booking: PropTypes.shape({
    id: PropTypes.string.isRequired,
    eventName: PropTypes.string.isRequired,
    eventCode: PropTypes.string.isRequired,
    status: PropTypes.oneOf(['confirmed', 'cancelled']).isRequired,
    startsAt: PropTypes.string.isRequired,
    tickets: PropTypes.number.isRequired,
    totalPriceMinor: PropTypes.number.isRequired,
    bookedAt: PropTypes.string.isRequired,
    cancelledAt: PropTypes.string,
  }).isRequired,
  onCancel: PropTypes.func.isRequired,
};

export function MyBookingsPage() {
  const query = useQuery({
    queryKey: ['my-bookings'],
    queryFn: listMyBookings,
    refetchOnWindowFocus: false,
  });
  const queryClient = useQueryClient();
  const [bookingToCancel, setBookingToCancel] = useState(null);
  const [actionMessage, setActionMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const cancellation = useMutation({
    mutationFn: cancelBooking,
    onSuccess: async (updatedBooking) => {
      queryClient.setQueryData(
        ['my-bookings'],
        (current) =>
          current && {
            ...current,
            items: current.items.map((booking) =>
              booking.id === updatedBooking.id ? updatedBooking : booking,
            ),
          },
      );
      setBookingToCancel(null);
      setActionError('');
      setActionMessage(`${eventNameLabel(updatedBooking.eventName)} booking cancelled.`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['my-bookings'] }),
        queryClient.invalidateQueries({ queryKey: ['events'] }),
      ]);
    },
    onError: (error) => {
      const message = cancellationMessage(error);
      setActionError(message);
      if (error?.code === 'ALREADY_CANCELLED' || error?.code === 'EVENT_STARTED') {
        queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
      }
    },
  });

  function openCancellation(booking) {
    setActionMessage('');
    setActionError('');
    setBookingToCancel(booking);
  }

  return (
    <section aria-labelledby="my-bookings-heading" className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[.2em] text-fuchsia-700">Your plans</p>
        <h1
          className="mt-2 text-3xl font-black tracking-tight text-slate-950"
          id="my-bookings-heading"
        >
          Your bookings
        </h1>
      </div>
      {actionMessage && (
        <p
          aria-live="polite"
          className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900"
          role="status"
        >
          {actionMessage}
        </p>
      )}
      {query.isPending && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2" role="status">
          <span className="sr-only">Loading your bookings…</span>
          {Array.from({ length: 2 }, (_, index) => (
            <div className="booking-skeleton-card" key={index}>
              <div className="skeleton-block booking-skeleton-art" />
              <div className="skeleton-line is-lg" />
              <div className="skeleton-line is-sm" />
              <div className="booking-skeleton-meta">
                <div className="skeleton-line" />
                <div className="skeleton-line" />
                <div className="skeleton-line" />
                <div className="skeleton-line" />
              </div>
            </div>
          ))}
        </div>
      )}
      {query.isError && (
        <div
          className="content-reveal rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center"
          role="alert"
        >
          <p className="font-bold text-rose-900">Could not load your bookings.</p>
          <button
            className="mt-3 rounded-full bg-slate-950 px-5 py-2 font-bold text-white"
            onClick={() => query.refetch()}
            type="button"
          >
            Try again
          </button>
        </div>
      )}
      {query.isSuccess && query.data.items.length === 0 && (
        <p className="content-reveal rounded-2xl border border-slate-200 bg-white px-5 py-12 text-center text-slate-600">
          No bookings yet. Find an event to get started.
        </p>
      )}
      {query.isSuccess && query.data.items.length > 0 && (
        <div className="content-reveal grid grid-cols-1 gap-4 md:grid-cols-2">
          {query.data.items.map((booking) => (
            <BookingCard booking={booking} key={booking.id} onCancel={openCancellation} />
          ))}
        </div>
      )}
      {bookingToCancel && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 sm:items-center sm:p-4">
          <section
            aria-labelledby="cancel-booking-title"
            aria-modal="true"
            className="w-full rounded-t-3xl bg-white p-6 shadow-2xl sm:max-w-lg sm:rounded-3xl"
            role="dialog"
          >
            <p className="text-xs font-bold uppercase tracking-[.18em] text-rose-700">
              Please confirm
            </p>
            <h2 className="mt-2 text-2xl font-black text-slate-950" id="cancel-booking-title">
              Cancel booking?
            </h2>
            <p className="mt-3 text-slate-700">
              Cancel {bookingToCancel.tickets}{' '}
              {bookingToCancel.tickets === 1 ? 'ticket' : 'tickets'} for{' '}
              {eventNameLabel(bookingToCancel.eventName)}?
            </p>
            {actionError && (
              <p
                aria-live="polite"
                className="mt-4 rounded-xl bg-rose-50 p-4 text-sm font-semibold text-rose-900"
                role="alert"
              >
                {actionError}
              </p>
            )}
            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                className="min-h-11 rounded-full border border-slate-300 px-5 py-2.5 font-bold text-slate-800 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-slate-700"
                disabled={cancellation.isPending}
                onClick={() => setBookingToCancel(null)}
                type="button"
              >
                Keep booking
              </button>
              <button
                className="min-h-11 rounded-full bg-rose-700 px-5 py-2.5 font-bold text-white hover:bg-rose-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={cancellation.isPending}
                onClick={() => cancellation.mutate(bookingToCancel.id)}
                type="button"
              >
                {cancellation.isPending ? 'Cancelling…' : 'Cancel booking'}
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
