const { timingSafeEqual } = require('node:crypto');
const { randomUUID } = require('node:crypto');
const express = require('express');
const { z } = require('zod');

function safeEqual(value, expected) {
  if (typeof value !== 'string' || typeof expected !== 'string') return false;
  const a = Buffer.from(value);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function createApp({ serviceToken, pool, bookingRepository }) {
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    req.id = req.get('x-request-id') || randomUUID();
    res.set('X-Request-Id', req.id);
    if (!safeEqual(req.get('x-service-token'), serviceToken)) {
      return res.status(401).json({ code: 'UNAUTHENTICATED', message: 'A valid service token is required.', requestId: req.id });
    }
    return next();
  });
  app.get('/internal/v1/events/:eventId/confirmed-booking-count', async (req, res) => {
    const parsedId = z.string().uuid().safeParse(req.params.eventId);
    if (!parsedId.success) return res.status(400).json({ code: 'VALIDATION_ERROR', message: 'Event id must be a UUID.', requestId: req.id });
    try {
      const result = await pool.connect();
      try {
        const count = await bookingRepository.countConfirmedBookings(result, parsedId.data);
        return res.json({ count });
      } finally { result.release(); }
    } catch {
      return res.status(503).json({ code: 'SERVICE_UNAVAILABLE', message: 'Booking query is unavailable.', requestId: req.id });
    }
  });
  return app;
}

module.exports = { createApp };
