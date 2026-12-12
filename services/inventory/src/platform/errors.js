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
  constructor() {
    super('EVENT_NOT_FOUND', 'Event was not found.', 404);
  }
}

class EventStartedError extends AppError {
  constructor() {
    super('EVENT_STARTED', 'Seats cannot be added after the event has started.', 409);
  }
}

class InsufficientSeatsError extends AppError {
  constructor() {
    super('INSUFFICIENT_SEATS', 'Not enough seats are available.', 409);
  }
}

const DATABASE_UNAVAILABLE_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'EHOSTUNREACH',
  'ENETUNREACH',
  '53300',
  '57P01',
  '57P02',
  '57P03',
  '08000',
  '08001',
  '08003',
  '08004',
  '08006',
  '08007',
  '08P01',
]);

function isDatabaseUnavailable(error) {
  return (
    DATABASE_UNAVAILABLE_CODES.has(error?.code) ||
    /timeout exceeded when trying to connect|connection terminated unexpectedly|connection pool.*(full|exhausted|timeout)/i.test(
      error?.message || '',
    )
  );
}

module.exports = {
  AppError,
  DATABASE_UNAVAILABLE_CODES,
  EventNotFoundError,
  EventStartedError,
  InsufficientSeatsError,
  isDatabaseUnavailable,
};
