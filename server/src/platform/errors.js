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

class ValidationError extends AppError {
  constructor(message = 'Request validation failed.', details) {
    super('VALIDATION_ERROR', message, 400, details);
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

class NotFoundError extends AppError {
  constructor(message = 'The requested resource was not found.', details) {
    super('NOT_FOUND', message, 404, details);
  }
}

module.exports = {
  AppError,
  ForbiddenError,
  NotFoundError,
  UnauthenticatedError,
  ValidationError,
};
