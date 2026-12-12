const { Pool } = require('pg');
const request = require('supertest');
const { createApp } = require('../src/app');
const { buildContainer } = require('../src/container');
const { closeTestPool, getTestPool } = require('./helpers/db');

function createTestApp(pool) {
  return createApp(buildContainer({
    config: {
      jwtSecret: 'identity-test-secret-not-for-production',
      jwtIssuer: 'identity.test',
      jwtAudience: 'event-ticket.test',
      jwtExpiresIn: '30m',
    },
    logger: undefined,
    pool,
    clock: { now: () => new Date('2026-06-01T12:00:00.000Z') },
  }));
}

describe('Identity readiness', () => {
  let testPool;

  beforeAll(() => {
    testPool = getTestPool();
  });

  afterAll(async () => {
    await closeTestPool();
  });

  it('returns 503 when the Identity database is unreachable', async () => {
    const unavailablePool = new Pool({
      connectionString: 'postgres://etb:etb_dev_password@127.0.0.1:1/unreachable',
      connectionTimeoutMillis: 100,
      max: 1,
    });
    const app = createTestApp(unavailablePool);

    try {
      const response = await request(app).get('/health/ready');
      expect(response.status).toBe(503);
      expect(response.body.status).toBe('unavailable');
    } finally {
      await unavailablePool.end();
    }
  });

  it('returns 200 when the Identity test database is available', async () => {
    const app = createTestApp(testPool);
    const response = await request(app).get('/health/ready');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: 'ok',
      checks: [{ name: 'postgres', status: 'ok' }],
    });
  });
});
