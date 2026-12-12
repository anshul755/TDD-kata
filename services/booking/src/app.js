const { randomUUID, timingSafeEqual } = require('node:crypto');
const express = require('express');
const { z } = require('zod');
const { AppError, isDatabaseUnavailable } = require('./platform/errors');
const { UnauthenticatedError } = require('./modules/bookings/domain/errors');
const { createRateLimiters } = require('./middleware/rate-limit');

const eventIdSchema = z.string().uuid();
const bookingIdSchema = z.string().uuid();
const bookBodySchema = z.object({ tickets: z.number().int().safe().min(1) }).strict();

async function readinessCheck(check, timeoutMs = 2_000) {
  let timer;
  try {
    return await Promise.race([
      Promise.resolve().then(check),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Readiness check timed out.')), timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

function safeEqual(value, expected) {
  if (typeof value !== 'string' || typeof expected !== 'string') return false;
  const received = Buffer.from(value);
  const configured = Buffer.from(expected);
  return received.length === configured.length && timingSafeEqual(received, configured);
}

function authenticate(tokenService) {
  return (req, res, next) => {
    const match = req.get('authorization')?.match(/^Bearer\s+([^\s]+)$/i);
    if (!match) return next(new UnauthenticatedError());
    try {
      const claims = tokenService.verify(match[1]);
      if (typeof claims.sub !== 'string') throw new Error('Token subject is missing.');
      req.auth = { userId: claims.sub, role: claims.role };
      return next();
    } catch {
      return next(new UnauthenticatedError());
    }
  };
}

function createApp(container) {
  const app = express();
  const rateLimiters = createRateLimiters({
    redis: container.redis || null,
    config: container.config || {},
    logger: container.logger,
    storeFactory: container.rateLimitStoreFactory,
  });
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));
  app.use((req, res, next) => {
    req.id = req.get('x-request-id') || randomUUID();
    res.set('X-Request-Id', req.id);
    next();
  });

  app.get('/health/live', (_req, res) => res.status(200).json({ status: 'ok' }));
  app.get('/health/ready', async (_req, res) => {
    const checks = {};
    let unavailable = false;
    let degraded = false;
    try {
      await readinessCheck(
        () => container.pool.query('SELECT 1'),
        container.config?.readinessTimeoutMs || 2_000,
      );
      checks.postgres = 'ok';
    } catch {
      checks.postgres = 'unavailable';
      unavailable = true;
    }
    if (container.redis) {
      try {
        await readinessCheck(
          () => container.redis.check(),
          container.config?.readinessTimeoutMs || 2_000,
        );
        checks.redis = 'ok';
      } catch {
        checks.redis = 'degraded';
        degraded = true;
      }
    }
    return res.status(unavailable ? 503 : 200).json({
      status: unavailable ? 'unavailable' : degraded ? 'degraded' : 'ok',
      checks,
    });
  });

  app.post(
    '/api/events/:eventId/book',
    authenticate(container.tokenService),
    rateLimiters.bookingLimiter,
    async (req, res, next) => {
      const eventId = eventIdSchema.safeParse(req.params.eventId);
      const body = bookBodySchema.safeParse(req.body);
      if (!eventId.success || !body.success) {
        return next(new AppError('VALIDATION_ERROR', 'Booking request fields are invalid.', 400));
      }
      try {
        const result = await container.useCases.createBooking.execute({
          eventId: eventId.data,
          userId: req.auth.userId,
          tickets: body.data.tickets,
          idempotencyKey: req.get('idempotency-key'),
          path: req.path,
          correlationId: req.id,
        });
        if (result.replayed) res.set('Idempotent-Replayed', 'true');
        return res.status(201).json(result.booking);
      } catch (error) {
        return next(error);
      }
    },
  );

  app.get('/api/bookings/me', authenticate(container.tokenService), async (req, res, next) => {
    let client;
    try {
      client = await container.pool.connect();
      const items = await container.bookingRepository.listByUserId(client, req.auth.userId);
      return res.json({ items });
    } catch (error) {
      return next(error);
    } finally {
      client?.release();
    }
  });

  app.post(
    '/api/bookings/:id/cancel',
    authenticate(container.tokenService),
    rateLimiters.cancelLimiter,
    async (req, res, next) => {
      const bookingId = bookingIdSchema.safeParse(req.params.id);
      if (!bookingId.success) {
        return next(new AppError('VALIDATION_ERROR', 'Booking id must be a UUID.', 400));
      }
      try {
        const booking = await container.useCases.cancelBooking.execute({
          bookingId: bookingId.data,
          userId: req.auth.userId,
          correlationId: req.id,
        });
        return res.status(200).json(booking);
      } catch (error) {
        return next(error);
      }
    },
  );

  app.get('/internal/v1/events/:eventId/confirmed-booking-count', async (req, res, next) => {
    if (!safeEqual(req.get('x-service-token'), container.serviceToken)) {
      return next(new UnauthenticatedError());
    }
    const eventId = eventIdSchema.safeParse(req.params.eventId);
    if (!eventId.success)
      return next(new AppError('VALIDATION_ERROR', 'Event id must be a UUID.', 400));
    let client;
    try {
      client = await container.pool.connect();
      const count = await container.bookingRepository.countConfirmedBookings(client, eventId.data);
      return res.json({ count });
    } catch (error) {
      return next(error);
    } finally {
      client?.release();
    }
  });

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
    if (error.name === 'ZodError')
      error = new AppError('VALIDATION_ERROR', 'Request fields are invalid.', 400);
    const httpStatus = error.httpStatus || 500;
    if (httpStatus >= 500) container.logger?.error?.(error);
    return res.status(httpStatus).json({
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
