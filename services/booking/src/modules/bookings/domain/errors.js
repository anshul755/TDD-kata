const { AppError } = require('../../../platform/errors');

class InvalidTicketQuantityError extends AppError {
  constructor() {
    super('VALIDATION_ERROR', 'Ticket quantity must be a valid whole number.', 400, {
      code: 'INVALID_QUANTITY',
    });
  }
}

class UnauthenticatedError extends AppError {
  constructor() {
    super('UNAUTHENTICATED', 'A valid bearer token is required.', 401);
  }
}

class InvalidIdempotencyKeyError extends AppError {
  constructor() {
    super('VALIDATION_ERROR', 'Idempotency-Key must be 8 to 128 permitted characters.', 400);
  }
}

class EventNotFoundError extends AppError {
  constructor() {
    super('EVENT_NOT_FOUND', 'Event was not found.', 404);
  }
}

class EventStartedError extends AppError {
  constructor() {
    super('EVENT_STARTED', 'This operation is not allowed after the event starts.', 409);
  }
}

class InsufficientSeatsError extends AppError {
  constructor() {
    super('INSUFFICIENT_SEATS', 'There are not enough seats available.', 409);
  }
}

class BookingNotFoundError extends AppError {
  constructor() {
    super('BOOKING_NOT_FOUND', 'Booking was not found.', 404);
  }
}

class NotBookingOwnerError extends AppError {
  constructor() {
    super('NOT_BOOKING_OWNER', 'This booking belongs to another user.', 403);
  }
}

class AlreadyCancelledError extends AppError {
  constructor() {
    super('ALREADY_CANCELLED', 'This booking has already been cancelled.', 409);
  }
}

class IdempotencyConflictError extends AppError {
  constructor() {
    super('IDEMPOTENCY_CONFLICT', 'Idempotency key was reused with a different request.', 409);
  }
}

module.exports = {
  AlreadyCancelledError,
  BookingNotFoundError,
  EventNotFoundError,
  EventStartedError,
  IdempotencyConflictError,
  InsufficientSeatsError,
  InvalidIdempotencyKeyError,
  InvalidTicketQuantityError,
  UnauthenticatedError,
  NotBookingOwnerError,
};
