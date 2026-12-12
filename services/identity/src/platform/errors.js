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

module.exports = { AppError, ForbiddenError, UnauthenticatedError };
