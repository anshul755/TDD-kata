import PropTypes from 'prop-types';
import { formatMinorToInr } from '../../utils/money.js';
import { EventArtwork } from '../../components/EventArtwork.jsx';
import { eventCodeLabel, eventDescriptionLabel, eventNameLabel } from '../../utils/event-copy.js';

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

export function EventCard({ event, onBook, onPreview, now = Date.now() }) {
  const name = eventNameLabel(event.name);
  const description = eventDescriptionLabel(event.description);
  const soldOut = event.availableSeats === 0;
  const started = Date.parse(event.startsAt) <= now;
  const disabled = soldOut || started;
  const availability = soldOut
    ? 'Sold out'
    : event.availableSeats <= 10
      ? `Only ${event.availableSeats} left`
      : `${event.availableSeats} available`;

  return (
    <article aria-label={`${name} event`} className="event-card">
      <button
        className="event-card-art event-art-button"
        type="button"
        aria-label={`View details for ${name}`}
        onClick={() => onPreview?.(event)}
      >
        <EventArtwork event={event} />
        <span className="event-art-cta" aria-hidden="true">
          View details ↗
        </span>
        <span className="event-card-art-category">{event.category}</span>
        <span
          className={`event-card-availability ${soldOut ? 'is-sold-out' : event.availableSeats <= 10 ? 'is-low' : ''}`}
        >
          <span className="availability-dot" />
          {availability}
        </span>
      </button>
      <div className="event-card-body">
        <p className="event-card-date">
          <span aria-hidden="true">◷</span>
          {formatLocalDateTime(event.startsAt)}
        </p>
        <h3 className="event-card-title">{name}</h3>
        <p className="event-card-venue">
          <span aria-hidden="true">⌖</span>
          {event.venue}
        </p>
        {description && <p className="event-card-description">{description}</p>}
        <p className="event-card-code">{eventCodeLabel(event.eventCode)}</p>
        <div className="event-card-footer">
          <div>
            <p className="event-card-price">
              {formatMinorToInr(event.unitPriceMinor)}
              <span> / ticket</span>
            </p>
            <p className="event-card-utc">{formatUtcTime(event.startsAt)}</p>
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
  onPreview: PropTypes.func,
  now: PropTypes.number,
};
