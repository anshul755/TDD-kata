import PropTypes from 'prop-types';
import { useQuery } from '@tanstack/react-query';
import { listMyBookings } from '../../api/bookings.js';
import { formatMinorToInr } from '../../utils/money.js';

function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function BookingCard({ booking }) {
  return (
    <article aria-label={`${booking.eventName} booking`} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-slate-950">{booking.eventName}</h2>
          <p className="mt-1 text-xs font-bold uppercase tracking-wider text-slate-500">{booking.eventCode}</p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${booking.status === 'confirmed' ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-700'}`}>
          {booking.status === 'confirmed' ? 'Confirmed' : 'Cancelled'}
        </span>
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-4 text-sm">
        <div><dt className="text-slate-500">Event date</dt><dd className="mt-1 font-semibold">{formatDate(booking.startsAt)}</dd></div>
        <div><dt className="text-slate-500">Tickets</dt><dd className="mt-1 font-semibold">{booking.tickets}</dd></div>
        <div><dt className="text-slate-500">Total</dt><dd className="mt-1 font-semibold">{formatMinorToInr(booking.totalPriceMinor)}</dd></div>
        <div><dt className="text-slate-500">Booked at</dt><dd className="mt-1 font-semibold">{formatDate(booking.bookedAt)}</dd></div>
      </dl>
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
  }).isRequired,
};

export function MyBookingsPage() {
  const query = useQuery({ queryKey: ['my-bookings'], queryFn: listMyBookings });

  return (
    <section aria-labelledby="my-bookings-heading" className="space-y-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[.2em] text-fuchsia-700">Your plans</p>
        <h1 className="mt-2 text-3xl font-black tracking-tight text-slate-950" id="my-bookings-heading">Your bookings</h1>
      </div>
      {query.isPending && <p aria-live="polite" className="py-10 text-center text-slate-600">Loading your bookings…</p>}
      {query.isError && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center" role="alert">
          <p className="font-bold text-rose-900">Could not load your bookings.</p>
          <button className="mt-3 rounded-full bg-slate-950 px-5 py-2 font-bold text-white" onClick={() => query.refetch()} type="button">Try again</button>
        </div>
      )}
      {query.isSuccess && query.data.items.length === 0 && (
        <p className="rounded-2xl border border-slate-200 bg-white px-5 py-12 text-center text-slate-600">No bookings yet. Find an event to get started.</p>
      )}
      {query.isSuccess && query.data.items.length > 0 && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">{query.data.items.map((booking) => <BookingCard booking={booking} key={booking.id} />)}</div>
      )}
    </section>
  );
}
