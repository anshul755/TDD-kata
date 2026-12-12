class AppError extends Error {
  constructor(code, message, httpStatus, details) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.httpStatus = httpStatus;
    this.details = details;
    Error.captureStackTrace?.(this, this.constructor);
  }
}

class UnauthenticatedError extends AppError {
  constructor(message = 'Authentication is required.', details) {
    super('UNAUTHENTICATED', message, 401, details);
  }
}

class ForbiddenError extends AppError {
  constructor(message = 'You are not allowed to perform this action.', details) {
    super('FORBIDDEN', message, 403, details);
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
  ForbiddenError,
  UnauthenticatedError,
  isDatabaseUnavailable,
};
