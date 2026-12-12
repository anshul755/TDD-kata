const express = require('express');
const { AppError, ValidationError } = require('./platform/errors');
const { requestId } = require('./middleware/request-id');
const { createEventRouter } = require('./modules/events/presentation/routes');

function createApp(container) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));
  app.use(requestId);
  app.use('/api/events', createEventRouter({
    tokenService: container.tokenService,
    createEventUseCase: container.useCases.createEvent,
    updateEventUseCase: container.useCases.updateEvent,
    deleteEventUseCase: container.useCases.deleteEvent,
    searchEventsUseCase: container.useCases.searchEvents,
  }));
  app.use((req, res, next) => next(new AppError('NOT_FOUND', 'Route was not found.', 404)));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.name === 'ZodError') {
      error = new ValidationError('Request fields are invalid.', error.issues);
    }
    if (error.httpStatus >= 500) container.logger.error(error);
    return res.status(error.httpStatus || 500).json({
      code: error.code || 'INTERNAL_ERROR',
      message: error.httpStatus ? error.message : 'An unexpected error occurred.',
      requestId: req.id,
    });
  });
  return app;
}

module.exports = { createApp };
