class AppError extends Error {
  constructor(code, message, httpStatus = 500) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.httpStatus = httpStatus;
    Error.captureStackTrace?.(this, this.constructor);
  }
}

class EventNotFoundError extends AppError {
  constructor() { super('EVENT_NOT_FOUND', 'Event was not found.', 404); }
}

class EventStartedError extends AppError {
  constructor() { super('EVENT_STARTED', 'Seats cannot be added after the event has started.', 409); }
}

class InsufficientSeatsError extends AppError {
  constructor() { super('INSUFFICIENT_SEATS', 'Not enough seats are available.', 409); }
}

module.exports = { AppError, EventNotFoundError, EventStartedError, InsufficientSeatsError };
