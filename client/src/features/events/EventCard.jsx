import PropTypes from 'prop-types';
import { formatMinorToInr } from '../../utils/money.js';

function formatLocalDateTime(value) {
  const date = new Date(value);
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function formatUtcTime(value) {
  const date = new Date(value);
  return new Intl.DateTimeFormat(undefined, {
    hour: '2-digit', minute: '2-digit', timeZone: 'UTC', timeZoneName: 'short',
  }).format(date);
}

export function EventCard({ event, onBook, now = Date.now() }) {
  const soldOut = event.availableSeats === 0;
  const started = Date.parse(event.startsAt) <= now;
  const disabled = soldOut || started;
  const availability = soldOut
    ? 'Sold out'
    : event.availableSeats <= 10
      ? `Only ${event.availableSeats} left`
      : `${event.availableSeats} available`;

  return (
    <article aria-label={`${event.name} event`} className="flex h-full flex-col rounded-3xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <span className="rounded-full bg-fuchsia-50 px-3 py-1 text-xs font-bold text-fuchsia-800">{event.category}</span>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${soldOut ? 'bg-slate-100 text-slate-600' : event.availableSeats <= 10 ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-800'}`}>
          {availability}
        </span>
      </div>
      <h2 className="mt-5 text-xl font-black tracking-tight text-slate-950">{event.name}</h2>
      <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-slate-500">{event.eventCode}</p>
      {event.description && <p className="mt-3 line-clamp-2 text-sm text-slate-600">{event.description}</p>}
      <dl className="mt-5 space-y-3 text-sm">
        <div>
          <dt className="sr-only">Venue</dt>
          <dd className="font-semibold text-slate-800">{event.venue}</dd>
        </div>
        <div>
          <dt className="sr-only">Date and time</dt>
          <dd>
            <time dateTime={event.startsAt}>{formatLocalDateTime(event.startsAt)}</time>
            <span className="mt-0.5 block text-xs text-slate-500">Your local time · {formatUtcTime(event.startsAt)}</span>
          </dd>
        </div>
      </dl>
      <div className="mt-auto flex items-center justify-between gap-3 pt-6">
        <p className="text-lg font-black text-slate-950">{formatMinorToInr(event.unitPriceMinor)}</p>
        <button
          className="rounded-full bg-fuchsia-700 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-fuchsia-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fuchsia-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
          disabled={disabled}
          onClick={() => onBook?.(event)}
          type="button"
        >
          {started ? 'Event started' : 'Book'}
        </button>
      </div>
    </article>
  );
}

EventCard.propTypes = {
  event: PropTypes.shape({
    id: PropTypes.string.isRequired,
    eventCode: PropTypes.string.isRequired,
    name: PropTypes.string.isRequired,
    description: PropTypes.string,
    venue: PropTypes.string.isRequired,
    category: PropTypes.string.isRequired,
    startsAt: PropTypes.string.isRequired,
    unitPriceMinor: PropTypes.number.isRequired,
    availableSeats: PropTypes.number.isRequired,
  }).isRequired,
  onBook: PropTypes.func,
  now: PropTypes.number,
};
