const { timingSafeEqual } = require('node:crypto');
const { randomUUID } = require('node:crypto');
const express = require('express');
const { z } = require('zod');
const { AppError, isDatabaseUnavailable } = require('./platform/errors');
const { authenticate } = require('./middleware/authenticate');
const { requireRole } = require('./middleware/require-role');

const initializeSchema = z
  .object({
    eventId: z.string().uuid(),
    capacity: z.number().int().min(1).max(100000),
    event: z
      .object({
        eventCode: z.string().min(1),
        name: z.string().min(1),
        description: z.string(),
        venue: z.string().min(1),
        category: z.string().min(1),
        startsAt: z.iso.datetime(),
        unitPriceMinor: z.number().int().safe().min(0),
        currency: z.literal('INR'),
        status: z.enum(['active', 'deleted']),
      })
      .strict()
      .optional(),
  })
  .strict();
const addSeatsSchema = z.object({ seats: z.number().int().min(1).max(10000) }).strict();
const reservationSchema = z
  .object({
    reservationId: z.string().uuid(),
    eventId: z.string().uuid(),
    tickets: z.number().int().min(1).max(10),
  })
  .strict();

function equalSecret(received, expected) {
  if (typeof received !== 'string' || typeof expected !== 'string') return false;
  const receivedBuffer = Buffer.from(received);
  const expectedBuffer = Buffer.from(expected);
  return (
    receivedBuffer.length === expectedBuffer.length &&
    timingSafeEqual(receivedBuffer, expectedBuffer)
  );
}

function createApp(container) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '20kb' }));
  app.use((req, res, next) => {
    req.id = req.get('x-request-id') || randomUUID();
    res.set('X-Request-Id', req.id);
    next();
  });
  app.get('/health/live', (_req, res) => res.status(200).json({ status: 'ok' }));
  app.get('/health/ready', async (_req, res) => {
    let timer;
    try {
      await Promise.race([
        container.pool.query('SELECT 1'),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('Readiness check timed out.')), 2_000);
        }),
      ]);
      return res.status(200).json({ status: 'ok', checks: { postgres: 'ok' } });
    } catch {
      return res.status(503).json({ status: 'unavailable', checks: { postgres: 'unavailable' } });
    } finally {
      clearTimeout(timer);
    }
  });
  const requireServiceToken = (req, res, next) => {
    if (!equalSecret(req.get('x-service-token'), container.serviceToken)) {
      return next(new AppError('UNAUTHENTICATED', 'A valid service token is required.', 401));
    }
    return next();
  };
  app.use('/internal/v1', requireServiceToken);

  app.post('/internal/v1/inventory/events', async (req, res, next) => {
    const parsed = initializeSchema.safeParse(req.body);
    if (!parsed.success)
      return next(new AppError('VALIDATION_ERROR', 'Inventory fields are invalid.', 400));
    try {
      await container.transaction((client) =>
        container.inventoryRepository.insert(client, parsed.data),
      );
      return res.status(204).end();
    } catch (error) {
      return next(error);
    }
  });

  app.put('/internal/v1/inventory/events/:eventId/catalog-projection', async (req, res, next) => {
    const eventId = z.string().uuid().safeParse(req.params.eventId);
    const event = initializeSchema.shape.event.safeParse(req.body);
    if (!eventId.success || !event.success || !event.data) {
      return next(new AppError('VALIDATION_ERROR', 'Catalog event projection is invalid.', 400));
    }
    try {
      await container.transaction((client) =>
        container.inventoryRepository.upsertEventProjection(client, eventId.data, event.data),
      );
      return res.status(204).end();
    } catch (error) {
      return next(error);
    }
  });

  app.delete('/internal/v1/inventory/events/:eventId', async (req, res, next) => {
    const eventId = z.string().uuid().safeParse(req.params.eventId);
    if (!eventId.success)
      return next(new AppError('VALIDATION_ERROR', 'Event id must be a UUID.', 400));
    try {
      await container.transaction((client) =>
        container.inventoryRepository.remove(client, eventId.data),
      );
      return res.status(204).end();
    } catch (error) {
      return next(error);
    }
  });

  app.get('/internal/v1/inventory/events/:eventId', async (req, res, next) => {
    const eventId = z.string().uuid().safeParse(req.params.eventId);
    if (!eventId.success)
      return next(new AppError('VALIDATION_ERROR', 'Event id must be a UUID.', 400));
    try {
      const inventory = await container.transaction((client) =>
        container.inventoryRepository.findByEventId(client, eventId.data),
      );
      if (!inventory) return next(new AppError('EVENT_NOT_FOUND', 'Inventory was not found.', 404));
      return res.json(inventory);
    } catch (error) {
      return next(error);
    }
  });

  app.get('/internal/v1/inventory/events', async (req, res, next) => {
    const raw = req.query.eventIds;
    const parsed = z
      .array(z.string().uuid())
      .min(1)
      .max(100)
      .safeParse(typeof raw === 'string' ? raw.split(',') : []);
    if (!parsed.success)
      return next(new AppError('VALIDATION_ERROR', 'Event ids must be 1 to 100 UUIDs.', 400));
    try {
      const items = await container.transaction((client) =>
        container.inventoryRepository.findByEventIds(client, parsed.data),
      );
      return res.json({ items });
    } catch (error) {
      return next(error);
    }
  });

  app.post('/internal/v1/inventory/reservations', async (req, res, next) => {
    const parsed = reservationSchema.safeParse(req.body);
    if (!parsed.success)
      return next(new AppError('VALIDATION_ERROR', 'Reservation fields are invalid.', 400));
    try {
      const inventory = await container.useCases.reserveSeats.execute(parsed.data, {
        correlationId: req.id,
      });
      return res.status(201).json(inventory);
    } catch (error) {
      return next(error);
    }
  });

  app.delete('/internal/v1/inventory/reservations/:reservationId', async (req, res, next) => {
    const reservationId = z.string().uuid().safeParse(req.params.reservationId);
    if (!reservationId.success)
      return next(new AppError('VALIDATION_ERROR', 'Reservation id must be a UUID.', 400));
    try {
      await container.useCases.reserveSeats.release(reservationId.data, { correlationId: req.id });
      return res.status(204).end();
    } catch (error) {
      return next(error);
    }
  });

  app.post(
    '/api/events/:eventId/add-seats',
    authenticate(container.tokenService),
    requireRole('admin'),
    (req, res, next) => {
      const id = z.string().uuid().safeParse(req.params.eventId);
      const body = addSeatsSchema.safeParse(req.body);
      if (!id.success || !body.success)
        return next(new AppError('VALIDATION_ERROR', 'Add-seats request is invalid.', 400));
      return container.useCases.addSeats
        .execute(id.data, body.data.seats, { correlationId: req.id })
        .then((event) => res.status(200).json(event), next);
    },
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
