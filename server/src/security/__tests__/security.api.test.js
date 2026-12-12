const express = require('express');
const pino = require('pino');
const request = require('supertest');
const { Writable } = require('node:stream');
const { createApp } = require('../../app');
const { createLogger } = require('../../platform/logger');
const { AppError } = require('../../platform/errors');
const { createLogger: createIdentityLogger } = require('../../../../services/identity/src/platform/logger');
const { createLogger: createCatalogLogger } = require('../../../../services/event-catalog/src/platform/logger');
const { createLogger: createBookingLogger } = require('../../../../services/booking/src/platform/logger');

function createSecurityApp() {
  const router = express.Router();
  router.post('/echo', (req, res) => res.json({ received: req.body }));
  router.get('/failure', (_req, _res, next) => {
    const error = new Error('SQL SELECT password_hash FROM users; stack: private');
    error.code = 'XX000';
    next(error);
  });
  router.get('/app-failure', (_req, _res, next) =>
    next(new AppError('INTERNAL_ERROR', 'SQL SELECT password_hash FROM users;', 500)),
  );
  return createApp({
    config: { corsOrigins: ['https://allowed.example'] },
    logger: pino({ level: 'silent' }),
    rateLimiters: { globalLimiter: (_req, _res, next) => next() },
    routers: [{ path: '/api', router }],
  });
}

describe('Gateway API security checks', () => {
  it('rejects oversized JSON with 413 and a request ID', async () => {
    const response = await request(createSecurityApp())
      .post('/api/echo')
      .set('X-Request-Id', 'oversized-body-check')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ payload: 'x'.repeat(101 * 1024) }));

    expect([400, 413]).toContain(response.status);
    expect(response.body).toMatchObject({ requestId: 'oversized-body-check' });
    expect(response.headers['x-request-id']).toBe('oversized-body-check');
  });

  it('returns correlated validation errors for malformed JSON', async () => {
    const response = await request(createSecurityApp())
      .post('/api/echo')
      .set('X-Request-Id', 'malformed-json-check')
      .set('Content-Type', 'application/json')
      .send('{"broken":');

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      code: 'VALIDATION_ERROR',
      requestId: 'malformed-json-check',
    });
    expect(response.headers['x-request-id']).toBe('malformed-json-check');
  });

  it('does not grant CORS access to a disallowed origin and sets Helmet headers', async () => {
    const response = await request(createSecurityApp())
      .get('/health/live')
      .set('Origin', 'https://attacker.example');

    expect(response.status).toBe(200);
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-frame-options']).toBe('SAMEORIGIN');
  });

  it('never returns stack, SQL text, or uncorrelated internal errors', async () => {
    const app = createSecurityApp();
    const response = await request(app).get('/api/failure');
    const appErrorResponse = await request(app).get('/api/app-failure');

    expect(response.status).toBe(500);
    expect(response.body.requestId).toBe(response.headers['x-request-id']);
    expect(JSON.stringify(response.body)).not.toMatch(/stack|SELECT|password_hash|XX000/i);
    expect(appErrorResponse.status).toBe(500);
    expect(JSON.stringify(appErrorResponse.body)).not.toMatch(/SELECT|password_hash/i);
  });

  it('redacts authorization and password data from captured Pino output', async () => {
    const lines = [];
    const output = new Writable({
      write(chunk, _encoding, callback) {
        lines.push(chunk.toString());
        callback();
      },
    });
    const logger = createLogger({ logLevel: 'info' }, output);
    logger.info(
      {
        authorization: 'Bearer security-test-token',
        password: 'security-test-password',
        password_hash: 'security-test-hash',
        req: { headers: { authorization: 'Bearer nested-security-token' } },
      },
      'security test',
    );
    await new Promise((resolve) => logger.flush(resolve));

    const logOutput = lines.join('');
    expect(logOutput).not.toContain('security-test-token');
    expect(logOutput).not.toContain('security-test-password');
    expect(logOutput).not.toContain('security-test-hash');
    expect(logOutput).not.toContain('nested-security-token');
  });

  it('redacts credential fields consistently in every service logger', async () => {
    const loggerFactories = [
      (output) => createIdentityLogger({}, output),
      (output) => createCatalogLogger('info', output),
      (output) => createBookingLogger({}, output),
    ];
    const credentialFields = {
      authorization: 'Bearer service-security-token',
      password: 'service-security-password',
      passwordHash: 'service-security-password-hash',
      password_hash: 'service-security-password-hash-snake',
      req: { headers: { authorization: 'Bearer service-nested-token' }, body: { password: 'nested-password' } },
    };

    for (const createServiceLogger of loggerFactories) {
      const lines = [];
      const output = new Writable({
        write(chunk, _encoding, callback) {
          lines.push(chunk.toString());
          callback();
        },
      });
      const streamLogger = createServiceLogger(output);
      streamLogger.info(credentialFields, 'service security test');
      await new Promise((resolve) => streamLogger.flush(resolve));
      const logOutput = lines.join('');
      expect(logOutput).toContain('service security test');
      expect(logOutput).not.toMatch(/service-security|nested-password/);
    }
  });
});
