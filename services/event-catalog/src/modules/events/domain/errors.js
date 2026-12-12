const { AppError } = require('../../../platform/errors');

class EventCodeTakenError extends AppError {
  constructor() {
    super('EVENT_CODE_TAKEN', 'An event with this code already exists.', 409);
  }
}

class EventNotFoundError extends AppError {
  constructor() { super('EVENT_NOT_FOUND', 'Event was not found.', 404); }
}

class EventHasBookingsError extends AppError {
  constructor() { super('EVENT_HAS_BOOKINGS', 'Start time cannot change after confirmed bookings exist.', 409); }
}

module.exports = { EventCodeTakenError, EventHasBookingsError, EventNotFoundError };
