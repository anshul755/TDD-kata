const { AppError, ForbiddenError, UnauthenticatedError } = require('../../../platform/errors');

class InvalidEmailError extends AppError {
  constructor() {
    super('VALIDATION_ERROR', 'Email address is invalid.', 400);
  }
}

class WeakPasswordError extends AppError {
  constructor() {
    super(
      'VALIDATION_ERROR',
      'Password must be 8 to 72 characters and contain at least one letter and one digit.',
      400,
    );
  }
}

class InvalidUserNameError extends AppError {
  constructor() {
    super('VALIDATION_ERROR', 'Name must be between 1 and 100 characters.', 400);
  }
}

class EmailTakenError extends AppError {
  constructor() {
    super('EMAIL_TAKEN', 'An account with this email already exists.', 409);
  }
}

class InvalidCredentialsError extends AppError {
  constructor() {
    super('INVALID_CREDENTIALS', 'Email or password is incorrect.', 401);
  }
}

class PasswordReuseError extends AppError {
  constructor() {
    super('VALIDATION_ERROR', 'New password must be different from the current password.', 400);
  }
}

module.exports = {
  EmailTakenError,
  ForbiddenError,
  InvalidCredentialsError,
  InvalidEmailError,
  InvalidUserNameError,
  PasswordReuseError,
  UnauthenticatedError,
  WeakPasswordError,
};
