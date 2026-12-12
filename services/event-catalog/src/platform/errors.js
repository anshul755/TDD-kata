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
  constructor(message = 'Request fields are invalid.', details) {
    super('VALIDATION_ERROR', message, 400, details);
  }
}

class UnauthenticatedError extends AppError {
  constructor() {
    super('UNAUTHENTICATED', 'A valid bearer token is required.', 401);
  }
}

class ForbiddenError extends AppError {
  constructor() {
    super('FORBIDDEN', 'Administrator access is required.', 403);
  }
}

class InventoryUnavailableError extends AppError {
  constructor(cause) {
    super('SERVICE_UNAVAILABLE', 'Inventory could not initialize event capacity.', 503);
    this.cause = cause;
  }
}

module.exports = {
  AppError,
  ForbiddenError,
  InventoryUnavailableError,
  UnauthenticatedError,
  ValidationError,
};
