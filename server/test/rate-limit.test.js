const express = require('express');
const pino = require('pino');
const request = require('supertest');
const { describe, expect, it } = require('@jest/globals');
const { createApp } = require('../src/app');
const { requestId } = require('../src/middleware/request-id');
const { createRateLimiters } = require('../src/middleware/rate-limit');

function storeFactory(keys) {
  const buckets = new Map();
  return (_redis, prefix, windowMs) => ({
    init() {},
    async increment(key) {
      keys.push(`${prefix}${key}`);
      const storeKey = `${prefix}${key}`;
      const current = buckets.get(storeKey);
      if (!current || current.expiresAt <= Date.now()) {
        const bucket = { hits: 1, expiresAt: Date.now() + windowMs };
        buckets.set(storeKey, bucket);
        return { totalHits: 1, resetTime: new Date(bucket.expiresAt) };
      }
      current.hits += 1;
      return { totalHits: current.hits, resetTime: new Date(current.expiresAt) };
    },
    async decrement() {},
    async resetKey(key) {
      buckets.delete(`${prefix}${key}`);
    },
  });
}

function appWithLimiter(limiter, route = '/login') {
  const app = express();
  app.use(express.json());
  app.use(requestId);
  app.post(route, limiter, (_req, res) => res.status(200).json({ status: 'ok' }));
  return app;
}

describe('Gateway rate limiters', () => {
  it('returns a request-correlated 429 after the login IP/email limit', async () => {
    const keys = [];
    const log = { warn: jest.fn() };
    const limiters = createRateLimiters({
      redis: { command: jest.fn() },
      logger: log,
      storeFactory: storeFactory(keys),
      config: { rateLimits: { login: { limit: 1, windowMs: 60_000 } } },
    });
    const app = appWithLimiter(limiters.loginLimiter);
    await request(app)
      .post('/login')
      .send({ email: 'secret@example.com', password: 'DoNotStore1' })
      .expect(200);
    const response = await request(app)
      .post('/login')
      .set('X-Request-Id', 'limited-login-123')
      .send({ email: 'secret@example.com', password: 'DoNotStore1' });

    expect(response.status).toBe(429);
    expect(response.body).toEqual({
      code: 'RATE_LIMITED',
      message: expect.any(String),
      requestId: 'limited-login-123',
    });
    expect(keys[0]).not.toContain('secret@example.com');
    expect(keys[0]).not.toContain('DoNotStore1');
  });

  it('isolates login buckets by email while applying the IP dimension', async () => {
    const keys = [];
    const limiters = createRateLimiters({
      redis: { command: jest.fn() },
      storeFactory: storeFactory(keys),
      config: { rateLimits: { login: { limit: 1, windowMs: 60_000 } } },
    });
    const app = appWithLimiter(limiters.loginLimiter);

    await request(app).post('/login').send({ email: 'one@example.com' }).expect(200);
    await request(app).post('/login').send({ email: 'two@example.com' }).expect(200);
    await request(app).post('/login').send({ email: 'one@example.com' }).expect(429);
    expect(keys[0]).not.toBe(keys[1]);
    expect(keys[0]).toBe(keys[2]);
  });

  it('resets the login window after its configured duration', async () => {
    const limiters = createRateLimiters({
      redis: { command: jest.fn() },
      storeFactory: storeFactory([]),
      config: { rateLimits: { login: { limit: 1, windowMs: 40 } } },
    });
    const app = appWithLimiter(limiters.loginLimiter);

    await request(app).post('/login').send({ email: 'one@example.com' }).expect(200);
    await request(app).post('/login').send({ email: 'one@example.com' }).expect(429);
    await new Promise((resolve) => setTimeout(resolve, 60));
    await request(app).post('/login').send({ email: 'one@example.com' }).expect(200);
  });

  it('fails open and counts Redis errors', async () => {
    let errors = 0;
    const redis = {
      command: async () => {
        errors += 1;
        throw new Error('Redis unavailable');
      },
      recordError() {
        errors += 1;
      },
    };
    const limiters = createRateLimiters({
      redis,
      storeFactory: () => ({
        init() {},
        increment: () => redis.command('INCR', 'key'),
        decrement() {},
        resetKey() {},
      }),
      config: { rateLimits: { global: { limit: 1, windowMs: 60_000 } } },
    });
    const response = await request(appWithLimiter(limiters.globalLimiter, '/ping')).post('/ping');

    expect(response.status).toBe(200);
    expect(errors).toBeGreaterThan(0);
  });

  it('uses no-op limiters when Redis is not configured', async () => {
    const limiters = createRateLimiters({ redis: null });
    const app = appWithLimiter(limiters.globalLimiter, '/ping');

    for (let attempt = 0; attempt < 3; attempt += 1) {
      await request(app).post('/ping').expect(200);
    }
  });

  it('applies the global limiter to Gateway API routes but not health routes', async () => {
    const keys = [];
    const limiters = createRateLimiters({
      redis: { command: jest.fn() },
      storeFactory: storeFactory(keys),
      config: { rateLimits: { global: { limit: 1, windowMs: 60_000 } } },
    });
    const router = express.Router();
    router.get('/ping', (_req, res) => res.json({ status: 'pong' }));
    const app = createApp({
      config: { corsOrigins: [] },
      logger: pino({ level: 'silent' }),
      rateLimiters: limiters,
      routers: [{ path: '/api', router }],
    });

    await request(app).get('/api/ping').expect(200);
    await request(app).get('/api/ping').expect(429);
    await request(app).get('/health/live').expect(200);
  });

  it('reports Redis unavailable as an optional readiness check', async () => {
    const app = createApp({
      config: { corsOrigins: [] },
      logger: pino({ level: 'silent' }),
      redis: {
        check: async () => {
          throw new Error('Redis is down');
        },
      },
      rateLimiters: {
        globalLimiter: (_req, _res, next) => next(),
        loginLimiter: (_req, _res, next) => next(),
      },
      readinessChecks: [{ name: 'postgres', check: async () => true }],
    });
    const response = await request(app).get('/health/ready');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: 'degraded',
      checks: [
        { name: 'postgres', status: 'ok' },
        { name: 'redis', status: 'degraded' },
      ],
    });
  });
});
