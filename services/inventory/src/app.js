const { timingSafeEqual } = require('node:crypto');
const { randomUUID } = require('node:crypto');
const express = require('express');
const { z } = require('zod');
const { AppError } = require('./platform/errors');

const initializeSchema = z.object({
  eventId: z.string().uuid(),
  capacity: z.number().int().min(1).max(100000),
}).strict();

function equalSecret(received, expected) {
  if (typeof received !== 'string' || typeof expected !== 'string') return false;
  const receivedBuffer = Buffer.from(received);
  const expectedBuffer = Buffer.from(expected);
  return receivedBuffer.length === expectedBuffer.length && timingSafeEqual(receivedBuffer, expectedBuffer);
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
  app.use((req, res, next) => {
    if (!equalSecret(req.get('x-service-token'), container.serviceToken)) {
      return next(new AppError('UNAUTHENTICATED', 'A valid service token is required.', 401));
    }
    return next();
  });

  app.post('/internal/v1/inventory/events', async (req, res, next) => {
    const parsed = initializeSchema.safeParse(req.body);
    if (!parsed.success) return next(new AppError('VALIDATION_ERROR', 'Inventory fields are invalid.', 400));
    try {
      await container.transaction((client) => container.inventoryRepository.insert(client, parsed.data));
      return res.status(204).end();
    } catch (error) {
      return next(error);
    }
  });

  app.delete('/internal/v1/inventory/events/:eventId', async (req, res, next) => {
    const eventId = z.string().uuid().safeParse(req.params.eventId);
    if (!eventId.success) return next(new AppError('VALIDATION_ERROR', 'Event id must be a UUID.', 400));
    try {
      await container.transaction((client) => container.inventoryRepository.remove(client, eventId.data));
      return res.status(204).end();
    } catch (error) {
      return next(error);
    }
  });

  app.get('/internal/v1/inventory/events/:eventId', async (req, res, next) => {
    const eventId = z.string().uuid().safeParse(req.params.eventId);
    if (!eventId.success) return next(new AppError('VALIDATION_ERROR', 'Event id must be a UUID.', 400));
    try {
      const inventory = await container.transaction((client) => container.inventoryRepository.findByEventId(client, eventId.data));
      if (!inventory) return next(new AppError('EVENT_NOT_FOUND', 'Inventory was not found.', 404));
      return res.json(inventory);
    } catch (error) { return next(error); }
  });

  app.get('/internal/v1/inventory/events', async (req, res, next) => {
    const raw = req.query.eventIds;
    const parsed = z.array(z.string().uuid()).min(1).max(100).safeParse(
      typeof raw === 'string' ? raw.split(',') : [],
    );
    if (!parsed.success) return next(new AppError('VALIDATION_ERROR', 'Event ids must be 1 to 100 UUIDs.', 400));
    try {
      const items = await container.transaction((client) => container.inventoryRepository.findByEventIds(client, parsed.data));
      return res.json({ items });
    } catch (error) { return next(error); }
  });

  app.use((req, res, next) => next(new AppError('NOT_FOUND', 'Route was not found.', 404)));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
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
