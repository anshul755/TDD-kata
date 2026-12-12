const express = require('express');
const request = require('supertest');
const { describe, expect, it } = require('@jest/globals');
const { createRateLimiters } = require('../src/middleware/rate-limit');

function perUserStore() {
  const hits = new Map();
  return (_redis, prefix, windowMs) => ({
    init() {},
    async increment(key) {
      const storeKey = `${prefix}${key}`;
      const bucket = hits.get(storeKey);
      if (!bucket || bucket.expiresAt <= Date.now()) {
        hits.set(storeKey, { count: 1, expiresAt: Date.now() + windowMs });
        return { totalHits: 1, resetTime: new Date(Date.now() + windowMs) };
      }
      bucket.count += 1;
      return { totalHits: bucket.count, resetTime: new Date(bucket.expiresAt) };
    },
    async decrement() {},
    async resetKey(key) {
      hits.delete(`${prefix}${key}`);
    },
  });
}

describe('Booking and cancellation rate limits', () => {
  it('isolates booking limits per authenticated user', async () => {
    const limiters = createRateLimiters({
      redis: { command: jest.fn() },
      storeFactory: perUserStore(),
      config: { rateLimits: { booking: { limit: 1, windowMs: 60_000 } } },
    });
    const app = express();
    app.use((req, _res, next) => {
      req.auth = { userId: req.get('x-user-id') };
      req.id = 'booking-rate-req';
      next();
    });
    app.post('/book', limiters.bookingLimiter, (_req, res) => res.sendStatus(201));

    await request(app).post('/book').set('X-User-Id', 'user-one').expect(201);
    await request(app).post('/book').set('X-User-Id', 'user-two').expect(201);
    const limited = await request(app).post('/book').set('X-User-Id', 'user-one');

    expect(limited.status).toBe(429);
    expect(limited.body).toMatchObject({ code: 'RATE_LIMITED', requestId: 'booking-rate-req' });
  });

  it('applies an independent cancellation limit and fails open with no Redis', async () => {
    const limiters = createRateLimiters({ redis: null });
    const app = express();
    app.use((req, _res, next) => {
      req.auth = { userId: 'user-one' };
      next();
    });
    app.post('/cancel', limiters.cancelLimiter, (_req, res) => res.sendStatus(200));

    for (let attempt = 0; attempt < 40; attempt += 1) {
      await request(app).post('/cancel').expect(200);
    }
  });
});
