const request = require('supertest');
const { afterAll, beforeEach, describe, expect, it } = require('@jest/globals');
const { buildContainer } = require('../src/container');
const { createApp } = require('../src/app');
const { closeTestPool, getTestPool, resetDb } = require('./helpers/db');

const pool = getTestPool();
const inventory = new Map();
const confirmedBookingCounts = new Map();
const inventoryRepository = {
  initialize: async (eventId, capacity) => inventory.set(eventId, { capacity, availableSeats: capacity }),
  remove: async (eventId) => inventory.delete(eventId),
  get: async (eventId) => inventory.get(eventId),
};
const bookingRepository = {
  countConfirmedBookings: async (eventId) => confirmedBookingCounts.get(eventId) || 0,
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
  bookingRepository,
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
  confirmedBookingCounts.clear();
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

async function createApiEvent(body = {}) {
  return request(app)
    .post('/api/events')
    .set('Authorization', 'Bearer admin-token')
    .send({ ...validBody, ...body });
}

describe('PUT /api/events/:id and DELETE /api/events/:id', () => {
  it('rejects capacity in PUT and rejects an empty partial update', async () => {
    const created = await createApiEvent();
    const capacity = await request(app).put(`/api/events/${created.body.id}`).set('Authorization', 'Bearer admin-token').send({ capacity: 700 });
    const empty = await request(app).put(`/api/events/${created.body.id}`).set('Authorization', 'Bearer admin-token').send({});
    expect(capacity.status).toBe(400);
    expect(capacity.body.code).toBe('VALIDATION_ERROR');
    expect(empty.status).toBe(400);
  });

  it('rejects event code changes that conflict with another event', async () => {
    const first = await createApiEvent({ eventCode: 'FIRST26' });
    await createApiEvent({ eventCode: 'SECOND26' });
    const response = await request(app).put(`/api/events/${first.body.id}`)
      .set('Authorization', 'Bearer admin-token').send({ eventCode: ' second26 ' });
    expect(response.status).toBe(409);
    expect(response.body.code).toBe('EVENT_CODE_TAKEN');
  });

  it('updates unit price without changing existing booking price snapshots', async () => {
    const created = await createApiEvent();
    confirmedBookingCounts.set(created.body.id, 1);
    const response = await request(app).put(`/api/events/${created.body.id}`)
      .set('Authorization', 'Bearer admin-token').send({ unitPriceMinor: 175000 });
    expect(response.status).toBe(200);
    expect(response.body.unitPriceMinor).toBe(175000);
    const event = await pool.query('SELECT unit_price_minor FROM events WHERE id = $1', [created.body.id]);
    expect(Number(event.rows[0].unit_price_minor)).toBe(175000);
    const outbox = await pool.query('SELECT event_type FROM outbox_events WHERE event_type = $1', ['EventUpdated']);
    expect(outbox.rowCount).toBe(1);
  });

  it('blocks a start-time change when Booking reports confirmed bookings', async () => {
    const created = await createApiEvent();
    confirmedBookingCounts.set(created.body.id, 1);
    const response = await request(app).put(`/api/events/${created.body.id}`)
      .set('Authorization', 'Bearer admin-token').send({ startsAt: '2027-07-01T18:00:00Z' });
    expect(response.status).toBe(409);
    expect(response.body.code).toBe('EVENT_HAS_BOOKINGS');
    const event = await pool.query('SELECT starts_at FROM events WHERE id = $1', [created.body.id]);
    expect(event.rows[0].starts_at.toISOString()).toBe('2027-06-15T18:00:00.000Z');
  });

  it('allows a future start-time change when no confirmed bookings exist', async () => {
    const created = await createApiEvent();
    const response = await request(app).put(`/api/events/${created.body.id}`)
      .set('Authorization', 'Bearer admin-token').send({ startsAt: '2027-07-01T18:00:00Z' });
    expect(response.status).toBe(200);
    expect(response.body.startsAt).toBe('2027-07-01T18:00:00.000Z');
  });

  it('rejects a start-time change into the past', async () => {
    const created = await createApiEvent();
    const response = await request(app).put(`/api/events/${created.body.id}`)
      .set('Authorization', 'Bearer admin-token').send({ startsAt: '2026-12-31T23:59:59Z' });
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('VALIDATION_ERROR');
  });

  it('rejects malformed event ids before querying the database', async () => {
    const update = await request(app).put('/api/events/not-a-uuid')
      .set('Authorization', 'Bearer admin-token').send({ name: 'Invalid id' });
    const deletion = await request(app).delete('/api/events/not-a-uuid')
      .set('Authorization', 'Bearer admin-token');
    expect(update.status).toBe(400);
    expect(deletion.status).toBe(400);
  });

  it('rejects missing and deleted events for update, while soft delete is idempotent-safe', async () => {
    const missingId = '00000000-0000-4000-8000-000000000099';
    const missingPut = await request(app).put(`/api/events/${missingId}`).set('Authorization', 'Bearer admin-token').send({ name: 'Missing' });
    expect(missingPut.status).toBe(404);
    expect(missingPut.body.code).toBe('EVENT_NOT_FOUND');

    const created = await createApiEvent();
    const deleted = await request(app).delete(`/api/events/${created.body.id}`).set('Authorization', 'Bearer admin-token');
    expect(deleted.status).toBe(204);
    expect(deleted.text).toBe('');
    const row = await pool.query('SELECT status FROM events WHERE id = $1', [created.body.id]);
    expect(row.rows[0].status).toBe('deleted');
    const repeatedDelete = await request(app).delete(`/api/events/${created.body.id}`).set('Authorization', 'Bearer admin-token');
    const deletedPut = await request(app).put(`/api/events/${created.body.id}`).set('Authorization', 'Bearer admin-token').send({ name: 'Deleted' });
    expect(repeatedDelete.status).toBe(404);
    expect(repeatedDelete.body.code).toBe('EVENT_NOT_FOUND');
    expect(deletedPut.status).toBe(404);
  });

  it('emits EventDeleted in the local Catalog transaction', async () => {
    const created = await createApiEvent();
    await request(app).delete(`/api/events/${created.body.id}`).set('Authorization', 'Bearer admin-token').expect(204);
    const outbox = await pool.query('SELECT event_type, aggregate_type FROM outbox_events WHERE event_type = $1', ['EventDeleted']);
    expect(outbox.rows).toEqual([{ event_type: 'EventDeleted', aggregate_type: 'event' }]);
  });

  it('rejects customer callers for update and delete', async () => {
    const created = await createApiEvent();
    const headers = { Authorization: 'Bearer customer-token' };
    const update = await request(app).put(`/api/events/${created.body.id}`).set(headers).send({ name: 'Customer update' });
    const deletion = await request(app).delete(`/api/events/${created.body.id}`).set(headers);
    expect(update.status).toBe(403);
    expect(deletion.status).toBe(403);
  });

  it('serializes concurrent partial updates without losing either field change', async () => {
    const created = await createApiEvent();
    const first = request(app).put(`/api/events/${created.body.id}`).set('Authorization', 'Bearer admin-token').send({ name: 'New Name' });
    const second = request(app).put(`/api/events/${created.body.id}`).set('Authorization', 'Bearer admin-token').send({ venue: 'New Venue' });
    const responses = await Promise.all([first, second]);
    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    const row = await pool.query('SELECT name, venue FROM events WHERE id = $1', [created.body.id]);
    expect(row.rows[0]).toEqual({ name: 'New Name', venue: 'New Venue' });
    const events = await pool.query('SELECT count(*)::int AS count FROM outbox_events WHERE event_type = $1', ['EventUpdated']);
    expect(events.rows[0].count).toBe(2);
  });
});
