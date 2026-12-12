const { ZodError } = require('zod');
const { AppError, ValidationError } = require('../platform/errors');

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

function errorHandler(logger) {
  return (error, req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }

    let status = 500;
    let code = 'INTERNAL_ERROR';
    let message = 'An unexpected error occurred.';

    if (error?.type === 'entity.too.large' || error?.status === 413) {
      status = 413;
      code = 'PAYLOAD_TOO_LARGE';
      message = 'The request body exceeds the allowed size.';
    } else if (
      error instanceof SyntaxError &&
      (error.status === 400 || Object.prototype.hasOwnProperty.call(error, 'body'))
    ) {
      status = 400;
      code = 'VALIDATION_ERROR';
      message = 'Request validation failed.';
    } else if (isDatabaseUnavailable(error)) {
      status = 503;
      code = 'SERVICE_UNAVAILABLE';
      message = 'A required service is temporarily unavailable.';
    } else if (error instanceof ZodError) {
      const validationError = new ValidationError();
      status = validationError.httpStatus;
      code = validationError.code;
      message = validationError.message;
    } else if (error instanceof AppError) {
      status = error.httpStatus;
      code = error.code;
      message = status >= 500 ? 'An unexpected error occurred.' : error.message;
    }

    const requestId = req.id;
    if (status >= 500) {
      logger?.error({ requestId, code }, 'Request failed');
    } else {
      logger?.warn({ requestId, code }, 'Request rejected');
    }

    res.status(status).json({ code, message, requestId });
  };
}

module.exports = { DATABASE_UNAVAILABLE_CODES, errorHandler, isDatabaseUnavailable };
