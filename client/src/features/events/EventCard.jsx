import PropTypes from 'prop-types';
import { formatMinorToInr } from '../../utils/money.js';

function formatLocalDateTime(value) {
  const date = new Date(value);
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function formatUtcTime(value) {
  const date = new Date(value);
  return new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
    timeZoneName: 'short',
  }).format(date);
}

function categoryGlyph(category) {
  const normalized = category.toLowerCase();
  if (normalized.includes('com')) return '☺';
  if (normalized.includes('cin') || normalized.includes('movie')) return '▣';
  if (normalized.includes('theatre')) return '✺';
  if (normalized.includes('sport')) return '◉';
  return '♫';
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
  const artworkClass = event.category.toLowerCase().replace(/[^a-z0-9]+/g, '-');

  return (
    <article aria-label={`${event.name} event`} className="event-card">
      <div className={`event-card-art category-art-${artworkClass}`} aria-hidden="true">
        <span className="event-card-art-orbit" />
        <span className="event-card-art-glyph">{categoryGlyph(event.category)}</span>
        <span className="event-card-art-category">{event.category}</span>
        <span
          className={`event-card-availability ${soldOut ? 'is-sold-out' : event.availableSeats <= 10 ? 'is-low' : ''}`}
        >
          <span className="availability-dot" />
          {availability}
        </span>
      </div>
      <div className="event-card-body">
        <p className="event-card-date">
          <span aria-hidden="true">◷</span>
          {formatLocalDateTime(event.startsAt)}
        </p>
        <h3 className="event-card-title">{event.name}</h3>
        <p className="event-card-venue">
          <span aria-hidden="true">⌖</span>
          {event.venue}
        </p>
        {event.description && <p className="event-card-description">{event.description}</p>}
        <p className="event-card-code">{event.eventCode}</p>
        <div className="event-card-footer">
          <div>
            <p className="event-card-price">
              {formatMinorToInr(event.unitPriceMinor)}
              <span> / ticket</span>
            </p>
            <p className="event-card-utc">Local time · {formatUtcTime(event.startsAt)}</p>
          </div>
          <button
            className="event-card-book"
            disabled={disabled}
            onClick={() => onBook?.(event)}
            type="button"
          >
            {started ? 'Event started' : 'Book'} <span aria-hidden="true">↗</span>
          </button>
        </div>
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
