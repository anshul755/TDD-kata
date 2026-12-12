const express = require('express');
const pino = require('pino');
const request = require('supertest');
const { z } = require('zod');
const { createApp } = require('../src/app');
const { AppError } = require('../src/platform/errors');

const config = {
  corsOrigins: ['http://localhost:5173'],
};

function createTestApp(readinessChecks = []) {
  const router = express.Router();
  router.get('/ping', (req, res) => res.json({ status: 'pong' }));
  router.get('/failure', () => {
    throw new AppError('UPSTREAM_FAILURE', 'Upstream failed.', 502);
  });
  router.get('/invalid', () => z.object({ name: z.string() }).parse({ name: 42 }));
  router.get('/unexpected', () => {
    throw new Error('sensitive implementation detail');
  });

  return createApp({
    config,
    logger: pino({ level: 'silent' }),
    readinessChecks,
    routers: [{ path: '/api', router }],
  });
}

describe('createApp', () => {
  it('returns a live response without checking downstream services', async () => {
    const check = jest.fn(() => false);
    const response = await request(createTestApp([{ name: 'booking', check }])).get(
      '/health/live',
    );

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
    expect(response.body.status).toBe('ok');
    expect(response.body.checks).toEqual([{ name: 'kafka', status: 'unavailable' }]);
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
      message: 'Upstream failed.',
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

  it('applies the configured CORS allow-list', async () => {
    const response = await request(createTestApp())
      .get('/api/ping')
      .set('Origin', 'http://localhost:5173');

    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });
});
