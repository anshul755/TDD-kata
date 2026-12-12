const TOPICS = Object.freeze({
  USER: 'user.events.v1',
  EVENT: 'event.events.v1',
  BOOKING: 'booking.events.v1',
  USER_DLQ: 'user.dlq.v1',
  EVENT_DLQ: 'event.dlq.v1',
  BOOKING_DLQ: 'booking.dlq.v1',
});

const userEventTypes = new Set(['UserRegistered', 'UserRoleChanged']);
const eventEventTypes = new Set(['EventCreated', 'EventUpdated', 'EventDeleted', 'SeatsAdded']);
const bookingEventTypes = new Set(['BookingConfirmed', 'BookingCancelled']);

function topicForEventType(eventType) {
  if (userEventTypes.has(eventType)) return TOPICS.USER;
  if (eventEventTypes.has(eventType)) return TOPICS.EVENT;
  if (bookingEventTypes.has(eventType)) return TOPICS.BOOKING;
  throw new TypeError(`Unsupported outbox event type: ${eventType}`);
}

function messageKeyForEvent(eventType, payload, aggregateId) {
  const topic = topicForEventType(eventType);
  const key = topic === TOPICS.USER ? payload.userId : payload.eventId;
  if (typeof key !== 'string' || key.length === 0) {
    throw new TypeError(`Outbox event ${eventType} is missing its ${topic === TOPICS.USER ? 'userId' : 'eventId'} message key.`);
  }
  return key || aggregateId;
}

module.exports = { TOPICS, topicForEventType, messageKeyForEvent };
