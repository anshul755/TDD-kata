const express = require('express');
const { timingSafeEqual } = require('node:crypto');
const { z } = require('zod');
const { AppError, ValidationError, isDatabaseUnavailable } = require('./platform/errors');
const { requestId } = require('./middleware/request-id');
const { createEventRouter } = require('./modules/events/presentation/routes');

function runReadinessCheck(operation, timeoutMs = 2_000) {
  let timer;
  return Promise.race([
    Promise.resolve().then(operation),
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Readiness check timed out.')), timeoutMs);
    }),
  ]).finally(() => clearTimeout(timer));
}

function createApp(container) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));
  app.use(requestId);
  app.get('/health/live', (_req, res) => res.status(200).json({ status: 'ok' }));
  app.get('/health/ready', async (_req, res) => {
    const checks = {};
    let unavailable = false;
    let degraded = false;
    try {
      await runReadinessCheck(() => container.pool.query('SELECT 1'));
      checks.postgres = 'ok';
    } catch {
      checks.postgres = 'unavailable';
      unavailable = true;
    }
    if (container.redis) {
      try {
        await runReadinessCheck(() => container.redis.check());
        checks.redis = 'ok';
      } catch {
        checks.redis = 'degraded';
        degraded = true;
      }
    }
    const status = unavailable ? 'unavailable' : degraded ? 'degraded' : 'ok';
    return res.status(unavailable ? 503 : 200).json({ status, checks });
  });
  app.get('/internal/v1/events/:eventId/booking-quote', async (req, res, next) => {
    const supplied = Buffer.from(req.get('x-service-token') || '');
    const configured = Buffer.from(container.config.bookingServiceToken || '');
    if (
      !configured.length ||
      supplied.length !== configured.length ||
      !timingSafeEqual(supplied, configured)
    ) {
      return next(new AppError('UNAUTHENTICATED', 'A valid service token is required.', 401));
    }
    const eventId = z.string().uuid().safeParse(req.params.eventId);
    if (!eventId.success) return next(new ValidationError('Event id must be a UUID.'));
    try {
      const quote = await container.transaction((client) =>
        container.repositories.events.findBookingQuote(client, eventId.data),
      );
      return res.json(quote);
    } catch (error) {
      return next(error);
    }
  });
  app.use(
    '/api/events',
    createEventRouter({
      tokenService: container.tokenService,
      createEventUseCase: container.useCases.createEvent,
      updateEventUseCase: container.useCases.updateEvent,
      deleteEventUseCase: container.useCases.deleteEvent,
      searchEventsUseCase: container.useCases.searchEvents,
      cacheInvalidator: container.cacheInvalidator,
      logger: container.logger,
    }),
  );
  app.use((req, res, next) => next(new AppError('NOT_FOUND', 'Route was not found.', 404)));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (isDatabaseUnavailable(error)) {
      error = new AppError(
        'SERVICE_UNAVAILABLE',
        'A required database is temporarily unavailable.',
        503,
      );
    }
    if (error.name === 'ZodError') {
      error = new ValidationError('Request fields are invalid.', error.issues);
    }
    if (error.httpStatus >= 500) container.logger.error(error);
    return res.status(error.httpStatus || 500).json({
      code: error.code || 'INTERNAL_ERROR',
      message:
        error.httpStatus && error.httpStatus < 500
          ? error.message
          : 'An unexpected error occurred.',
      requestId: req.id,
    });
  });
  return app;
}

module.exports = { createApp };
