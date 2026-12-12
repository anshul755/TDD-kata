const {
  AlreadyCancelledError,
  BookingNotFoundError,
  EventNotFoundError,
  EventStartedError,
  InsufficientSeatsError,
  NotBookingOwnerError,
} = require('./errors');

const BOOKING_STATUS = Object.freeze({
  PENDING: 'pending',
  CONFIRMED: 'confirmed',
  CANCELLED: 'cancelled',
  REJECTED: 'rejected',
});

function timestampMillis(value) {
  return value instanceof Date ? value.getTime() : Date.parse(value);
}

function assertBookable({ event, availableSeats, quantity, now }) {
  if (!event || event.status === 'deleted') throw new EventNotFoundError();
  if (timestampMillis(now) >= timestampMillis(event.startsAt)) throw new EventStartedError();
  if (quantity > availableSeats) throw new InsufficientSeatsError();
}

function assertCancellable({ booking, userId, event, now }) {
  if (!booking) throw new BookingNotFoundError();
  if (booking.userId !== userId) throw new NotBookingOwnerError();
  if (booking.status === BOOKING_STATUS.CANCELLED) throw new AlreadyCancelledError();
  if (event && timestampMillis(now) >= timestampMillis(event.startsAt)) {
    throw new EventStartedError();
  }
}

module.exports = { BOOKING_STATUS, assertBookable, assertCancellable };
