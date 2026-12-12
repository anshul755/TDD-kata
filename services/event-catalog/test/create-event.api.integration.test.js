const request = require('supertest');
const { afterAll, beforeEach, describe, expect, it } = require('@jest/globals');
const { buildContainer } = require('../src/container');
const { createApp } = require('../src/app');
const { closeTestPool, getTestPool, resetDb } = require('./helpers/db');

const pool = getTestPool();
const inventory = new Map();
const inventoryRepository = {
  initialize: async (eventId, capacity) => inventory.set(eventId, { capacity, availableSeats: capacity }),
  remove: async (eventId) => inventory.delete(eventId),
};
const tokenService = {
  verify(token) {
    if (token === 'admin-token') return { sub: 'admin-1', role: 'admin' };
    if (token === 'customer-token') return { sub: 'customer-1', role: 'customer' };
    throw new Error('Invalid token');
  },
};
const clock = { now: () => new Date('2027-01-01T00:00:00.000Z') };
const app = createApp(buildContainer({
  config: { requestIdHeader: 'x-request-id' },
  logger: { error: jest.fn() },
  pool,
  clock,
  inventoryRepository,
  tokenService,
  idGenerator: require('node:crypto').randomUUID,
}));

const validBody = {
  eventCode: 'SUMMER26',
  name: 'Summer Sounds',
  description: 'Outdoor music festival',
  venue: 'Central Grounds',
  category: 'Music',
  startsAt: '2027-06-15T18:00:00Z',
  unitPriceMinor: 150000,
  capacity: 500,
};

beforeEach(async () => {
  inventory.clear();
  await resetDb(pool);
});
afterAll(() => closeTestPool());

describe('POST /api/events', () => {
  it('creates an event for admins and returns the OpenAPI Event DTO', async () => {
    const response = await request(app).post('/api/events').set('Authorization', 'Bearer admin-token').send(validBody);
    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      id: expect.any(String),
      eventCode: 'SUMMER26',
      name: 'Summer Sounds',
      description: 'Outdoor music festival',
      venue: 'Central Grounds',
      category: 'Music',
      startsAt: '2027-06-15T18:00:00.000Z',
      unitPriceMinor: 150000,
      currency: 'INR',
      capacity: 500,
      availableSeats: 500,
      status: 'active',
    });
    expect(inventory.get(response.body.id)).toEqual({ capacity: 500, availableSeats: 500 });
    const result = await pool.query('SELECT event_type, payload FROM outbox_events');
    expect(result.rowCount).toBe(1);
    expect(result.rows[0].event_type).toBe('EventCreated');
    expect(result.rows[0].payload).toMatchObject({ eventId: response.body.id, capacity: 500 });
  });

  it('rejects anonymous and customer callers', async () => {
    const anonymous = await request(app).post('/api/events').send(validBody);
    const customer = await request(app).post('/api/events').set('Authorization', 'Bearer customer-token').send(validBody);
    expect(anonymous.status).toBe(401);
    expect(anonymous.body.code).toBe('UNAUTHENTICATED');
    expect(customer.status).toBe(403);
    expect(customer.body.code).toBe('FORBIDDEN');
  });

  it('rejects unknown fields and past startsAt values', async () => {
    const invalid = await request(app).post('/api/events').set('Authorization', 'Bearer admin-token').send({ ...validBody, extra: true });
    const past = await request(app).post('/api/events').set('Authorization', 'Bearer admin-token').send({ ...validBody, eventCode: 'PAST01', startsAt: '2026-12-31T23:59:59Z' });
    expect(invalid.status).toBe(400);
    expect(invalid.body.code).toBe('VALIDATION_ERROR');
    expect(past.status).toBe(400);
    expect(past.body.code).toBe('VALIDATION_ERROR');
  });

  it('rejects duplicate event codes that differ only by case and compensates Inventory', async () => {
    const first = await request(app).post('/api/events').set('Authorization', 'Bearer admin-token').send(validBody);
    const second = await request(app).post('/api/events').set('Authorization', 'Bearer admin-token').send({ ...validBody, eventCode: 'summer26' });
    expect(first.status).toBe(201);
    expect(second.status).toBe(409);
    expect(second.body.code).toBe('EVENT_CODE_TAKEN');
    expect(inventory.size).toBe(1);
    const result = await pool.query('SELECT count(*)::int AS count FROM outbox_events');
    expect(result.rows[0].count).toBe(1);
  });

  it('creates exactly one event and inventory record for concurrent duplicate requests', async () => {
    const responses = await Promise.all([
      request(app).post('/api/events').set('Authorization', 'Bearer admin-token').send(validBody),
      request(app).post('/api/events').set('Authorization', 'Bearer admin-token').send(validBody),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    const result = await pool.query('SELECT count(*)::int AS count FROM events');
    expect(result.rows[0].count).toBe(1);
    expect(inventory.size).toBe(1);
  });

  it('does not commit Catalog event or outbox when Inventory initialization fails', async () => {
    const failingInventory = {
      initialize: async () => { throw new Error('Inventory unavailable'); },
      remove: async () => undefined,
    };
    const failingApp = createApp(buildContainer({
      config: { requestIdHeader: 'x-request-id' },
      logger: { error: jest.fn() },
      pool,
      clock,
      inventoryRepository: failingInventory,
      tokenService,
    }));
    const response = await request(failingApp).post('/api/events').set('Authorization', 'Bearer admin-token').send(validBody);
    expect(response.status).toBe(503);
    const events = await pool.query('SELECT count(*)::int AS count FROM events');
    const outbox = await pool.query('SELECT count(*)::int AS count FROM outbox_events');
    expect(events.rows[0].count).toBe(0);
    expect(outbox.rows[0].count).toBe(0);
  });
});
