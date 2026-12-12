const { ZodError } = require('zod');
const { AppError, ValidationError } = require('../platform/errors');

function errorHandler(logger) {
  return (error, req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }

    let status = 500;
    let code = 'INTERNAL_ERROR';
    let message = 'An unexpected error occurred.';

    if (error instanceof ZodError) {
      const validationError = new ValidationError();
      status = validationError.httpStatus;
      code = validationError.code;
      message = validationError.message;
    } else if (error instanceof AppError) {
      status = error.httpStatus;
      code = error.code;
      message = error.message;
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

module.exports = { errorHandler };
