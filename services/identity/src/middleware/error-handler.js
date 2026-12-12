const { ZodError } = require('zod');
const { AppError, isDatabaseUnavailable } = require('../platform/errors');

function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  if (error instanceof ZodError) {
    return res.status(400).json({
      code: 'VALIDATION_ERROR',
      message: 'Request validation failed.',
      requestId: req.id,
    });
  }

  if (isDatabaseUnavailable(error)) {
    return res.status(503).json({
      code: 'SERVICE_UNAVAILABLE',
      message: 'A required database is temporarily unavailable.',
      requestId: req.id,
    });
  }

  if (error instanceof AppError) {
    return res.status(error.httpStatus).json({
      code: error.code,
      message: error.httpStatus >= 500 ? 'An unexpected error occurred.' : error.message,
      requestId: req.id,
    });
  }

  return res.status(500).json({
    code: 'INTERNAL_ERROR',
    message: 'An unexpected error occurred.',
    requestId: req.id,
  });
}

module.exports = { errorHandler };
