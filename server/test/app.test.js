const express = require('express');
const pino = require('pino');
const request = require('supertest');
const { z } = require('zod');
const { createApp } = require('../src/app');
const { AppError } = require('../src/platform/errors');

const config = {
  corsOrigins: ['http://localhost:5173'],
};

function createTestApp(readinessChecks = [], options = {}) {
  const router = express.Router();
  router.get('/ping', (req, res) => res.json({ status: 'pong' }));
  router.get('/failure', () => {
    throw new AppError('UPSTREAM_FAILURE', 'Upstream failed.', 502);
  });
  router.get('/db-failure', () => {
    const error = new Error('connect ECONNREFUSED');
    error.code = 'ECONNREFUSED';
    throw error;
  });
  router.get('/db-usecase', async (_req, res, next) => {
    try {
      await options.useCase.execute();
      return res.sendStatus(204);
    } catch (error) {
      return next(error);
    }
  });
  router.post('/events/:eventId/book', (_req, res) => res.status(201).json({ id: 'booking-1' }));
  router.post('/bookings/:id/cancel', (_req, res) => res.status(200).json({ status: 'cancelled' }));
  router.get('/insufficient', (_req, res) => res.status(409).json({ code: 'INSUFFICIENT_SEATS' }));
  router.get('/invalid', () => z.object({ name: z.string() }).parse({ name: 42 }));
  router.get('/unexpected', () => {
    throw new Error('sensitive implementation detail');
  });

  return createApp({
    logger: pino({ level: 'silent' }),
    readinessChecks,
    config: {
      ...config,
      metricsToken: options.metricsToken,
      requestTimeoutMs: options.requestTimeoutMs,
      readinessTimeoutMs: options.readinessTimeoutMs,
    },
    pool: options.pool,
    redis: options.redis,
    getOutboxBacklog: options.getOutboxBacklog,
    rateLimiters: { globalLimiter: (_req, _res, next) => next() },
    routers: [{ path: '/api', router }],
  });
}

describe('createApp', () => {
  it('returns a live response without checking downstream services', async () => {
    const check = jest.fn(() => false);
    const response = await request(createTestApp([{ name: 'booking', check }])).get('/health/live');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
    expect(check).not.toHaveBeenCalled();
  });

  it('returns ready when required checks pass', async () => {
    const response = await request(
      createTestApp([{ name: 'identity', check: async () => true }]),
    ).get('/health/ready');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: 'ok',
      checks: [{ name: 'identity', status: 'ok' }],
    });
  });

  it('returns unavailable when a required readiness check fails', async () => {
    const response = await request(
      createTestApp([{ name: 'booking', required: true, check: async () => false }]),
    ).get('/health/ready');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      status: 'unavailable',
      checks: [{ name: 'booking', status: 'unavailable' }],
    });
  });

  it('stays ready when only an optional readiness check fails', async () => {
    const response = await request(
      createTestApp([{ name: 'kafka', required: false, check: async () => false }]),
    ).get('/health/ready');

    expect(response.status).toBe(200);
    expect(response.body.status).toBe('degraded');
    expect(response.body.checks).toEqual([{ name: 'kafka', status: 'degraded' }]);
  });

  it('times out an unresponsive readiness dependency after the configured check timeout', async () => {
    const response = await request(
      createTestApp([{ name: 'postgres', required: true, check: () => new Promise(() => {}) }], {
        readinessTimeoutMs: 15,
      }),
    ).get('/health/ready');

    expect(response.status).toBe(503);
    expect(response.body.checks).toEqual([{ name: 'postgres', status: 'unavailable' }]);
  });

  it('mounts routers under their gateway path', async () => {
    const response = await request(createTestApp()).get('/api/ping');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'pong' });
  });

  it('preserves an incoming request ID and returns it in the response header', async () => {
    const response = await request(createTestApp())
      .get('/api/ping')
      .set('X-Request-Id', 'client-request-123');

    expect(response.headers['x-request-id']).toBe('client-request-123');
  });

  it('generates a request ID when the client did not supply one', async () => {
    const response = await request(createTestApp()).get('/api/ping');

    expect(response.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/i);
  });

  it('maps AppError to its status and the standard public error body', async () => {
    const response = await request(createTestApp()).get('/api/failure');

    expect(response.status).toBe(502);
    expect(response.body).toEqual({
      code: 'UPSTREAM_FAILURE',
      message: 'An unexpected error occurred.',
      requestId: response.headers['x-request-id'],
    });
  });

  it('maps Zod errors to a 400 validation response without leaking internal details', async () => {
    const response = await request(createTestApp()).get('/api/invalid');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      code: 'VALIDATION_ERROR',
      message: 'Request validation failed.',
      requestId: response.headers['x-request-id'],
    });
  });

  it('maps unknown errors to a generic 500 without exposing the stack or message', async () => {
    const response = await request(createTestApp()).get('/api/unexpected');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred.',
      requestId: response.headers['x-request-id'],
    });
    expect(JSON.stringify(response.body)).not.toContain('sensitive');
    expect(JSON.stringify(response.body)).not.toContain('stack');
  });

  it('returns the standard not-found error for an unregistered route', async () => {
    const response = await request(createTestApp()).get('/missing');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      code: 'NOT_FOUND',
      message: 'The requested resource was not found.',
      requestId: response.headers['x-request-id'],
    });
  });

  it('returns 503 when a downstream database pool reports connection refused', async () => {
    const response = await request(createTestApp()).get('/api/db-failure').expect(503);
    expect(response.body.code).toBe('SERVICE_UNAVAILABLE');
  });

  it('maps a database failure from a use case to 503 instead of 500', async () => {
    const error = new Error('connect ECONNREFUSED');
    error.code = 'ECONNREFUSED';
    const closedPool = { query: jest.fn().mockRejectedValue(error) };
    const response = await request(
      createTestApp([], {
        useCase: { execute: () => closedPool.query('SELECT 1') },
      }),
    ).get('/api/db-usecase');

    expect(response.status).toBe(503);
    expect(response.body.code).toBe('SERVICE_UNAVAILABLE');
  });

  it('times out a slow request with the standard 503 response', async () => {
    const app = express.Router();
    app.get('/slow', async (_req, res) => {
      await new Promise((resolve) => setTimeout(resolve, 50));
      res.json({ status: 'too-late' });
    });
    const response = await request(
      createApp({
        config: { corsOrigins: [], requestTimeoutMs: 10 },
        logger: pino({ level: 'silent' }),
        routers: [{ path: '/api', router: app }],
      }),
    ).get('/api/slow');

    expect(response.status).toBe(503);
    expect(response.body.code).toBe('SERVICE_UNAVAILABLE');
  });

  it('protects Prometheus metrics when METRICS_TOKEN is configured', async () => {
    const app = createTestApp([], {
      metricsToken: 'metrics-secret',
      pool: { totalCount: 3, idleCount: 2, waitingCount: 1 },
      redis: { getErrorCount: () => 4 },
      getOutboxBacklog: async () => 7,
    });
    await request(app).get('/api/ping').expect(200);
    await request(app).get('/api/failure').expect(502);
    await request(app).post('/api/events/event-1/book').expect(201);
    await request(app).post('/api/bookings/booking-1/cancel').expect(200);
    await request(app).get('/api/insufficient').expect(409);
    await request(app).get('/internal/metrics').expect(401);
    const metrics = await request(app)
      .get('/internal/metrics')
      .set('Authorization', 'Bearer metrics-secret')
      .expect(200);

    expect(metrics.headers['content-type']).toMatch(/text\/plain/);
    expect(metrics.text).toContain('api_http_request_duration_seconds');
    expect(metrics.text).toContain('route="/api/ping"');
    expect(metrics.text).toContain('status="200"');
    expect(metrics.text).toContain('api_http_5xx_total');
    expect(metrics.text).toContain('api_db_pool_total 3');
    expect(metrics.text).toContain('api_db_pool_waiting 1');
    expect(metrics.text).toContain('api_bookings_confirmed_total 1');
    expect(metrics.text).toContain('api_bookings_cancelled_total 1');
    expect(metrics.text).toContain('api_insufficient_seats_conflicts_total 1');
    expect(metrics.text).toContain('api_redis_errors_total 4');
    expect(metrics.text).toContain('api_outbox_backlog 7');
  });

  it('applies the configured CORS allow-list', async () => {
    const response = await request(createTestApp())
      .get('/api/ping')
      .set('Origin', 'http://localhost:5173');

    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });
});
