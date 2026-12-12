const request = require('supertest');
const { afterAll, beforeEach, describe, expect, it } = require('@jest/globals');
const { createApp } = require('../src/app');
const { buildContainer } = require('../src/container');
const { closeTestPool, getTestPool, resetDb } = require('./helpers/db');

class MutableClock {
  constructor(value) { this.set(value); }
  now() { return new Date(this.value.getTime()); }
  set(value) { this.value = new Date(value); }
}

const pool = getTestPool();
const clock = new MutableClock('2027-01-01T00:00:00.000Z');
const tokenService = {
  verify(token) {
    if (token === 'admin-token') return { sub: 'admin-1', role: 'admin' };
    if (token === 'customer-token') return { sub: 'customer-1', role: 'customer' };
    throw new Error('Invalid token');
  },
};
const app = createApp(buildContainer({ pool, serviceToken: 'inventory-service-token', tokenService, clock }));
const eventId = '10000000-0000-4000-8000-000000000001';
const event = {
  eventCode: 'SUMMER26', name: 'Summer Sounds', description: 'Live music', venue: 'Central Hall',
  category: 'Music', startsAt: '2027-06-15T18:00:00.000Z', unitPriceMinor: 150000, currency: 'INR', status: 'active',
};

async function seedEvent(overrides = {}) {
  const values = { ...event, ...overrides };
  await pool.query(
    `INSERT INTO event_catalog_projection
      (event_id,event_code,name,description,venue,category,starts_at,unit_price_minor,currency,status)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [eventId, values.eventCode, values.name, values.description, values.venue, values.category,
      values.startsAt, values.unitPriceMinor, values.currency, values.status],
  );
  await pool.query('INSERT INTO event_inventory(event_id,capacity,available_seats) VALUES($1,10,4)', [eventId]);
}

beforeEach(async () => {
  clock.set('2027-01-01T00:00:00.000Z');
  await resetDb(pool);
  await seedEvent();
});
afterAll(() => closeTestPool());

function addSeats(body, token = 'admin-token', id = eventId) {
  const call = request(app).post(`/api/events/${id}/add-seats`);
  if (token) call.set('Authorization', `Bearer ${token}`);
  return call.send(body);
}

describe('POST /api/events/:id/add-seats', () => {
  it('adds seats atomically and returns the Event DTO with updated inventory', async () => {
    const response = await addSeats({ seats: 6 });
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      id: eventId, eventCode: 'SUMMER26', name: 'Summer Sounds', status: 'active',
      startsAt: event.startsAt, unitPriceMinor: 150000, capacity: 16, availableSeats: 10,
    });
    const result = await pool.query('SELECT capacity, available_seats FROM event_inventory WHERE event_id = $1', [eventId]);
    expect(result.rows).toEqual([{ capacity: 16, available_seats: 10 }]);
    const outbox = await pool.query('SELECT event_type, aggregate_type, payload FROM outbox_events');
    expect(outbox.rows).toEqual([expect.objectContaining({
      event_type: 'SeatsAdded', aggregate_type: 'event',
      payload: expect.objectContaining({ eventId, seatsAdded: 6, capacity: 16, availableSeats: 10 }),
    })]);
  });

  it.each([0, -1, 1.5, '2', undefined])('rejects invalid seats input %j without changing state', async (seats) => {
    const body = seats === undefined ? {} : { seats };
    const response = await addSeats(body);
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('VALIDATION_ERROR');
    const inventory = await pool.query('SELECT capacity, available_seats FROM event_inventory WHERE event_id=$1', [eventId]);
    const outbox = await pool.query('SELECT count(*)::int AS count FROM outbox_events');
    expect(inventory.rows[0]).toEqual({ capacity: 10, available_seats: 4 });
    expect(outbox.rows[0].count).toBe(0);
  });

  it('rejects anonymous users and customers', async () => {
    const anonymous = await addSeats({ seats: 1 }, null);
    const customer = await addSeats({ seats: 1 }, 'customer-token');
    expect(anonymous.status).toBe(401);
    expect(anonymous.body.code).toBe('UNAUTHENTICATED');
    expect(customer.status).toBe(403);
    expect(customer.body.code).toBe('FORBIDDEN');
  });

  it('returns EVENT_NOT_FOUND for unknown or deleted events', async () => {
    const unknown = await addSeats({ seats: 1 }, 'admin-token', '30000000-0000-4000-8000-000000000001');
    expect(unknown.status).toBe(404);
    expect(unknown.body.code).toBe('EVENT_NOT_FOUND');
    await pool.query("UPDATE event_catalog_projection SET status='deleted' WHERE event_id=$1", [eventId]);
    const deleted = await addSeats({ seats: 1 });
    expect(deleted.status).toBe(404);
    expect(deleted.body.code).toBe('EVENT_NOT_FOUND');
  });

  it('rejects events that have already started without writing an outbox event', async () => {
    await pool.query('UPDATE event_catalog_projection SET starts_at=$2 WHERE event_id=$1', [eventId, '2026-12-31T23:59:59.000Z']);
    const response = await addSeats({ seats: 1 });
    expect(response.status).toBe(409);
    expect(response.body.code).toBe('EVENT_STARTED');
    const outbox = await pool.query('SELECT count(*)::int AS count FROM outbox_events');
    expect(outbox.rows[0].count).toBe(0);
  });

  it('serializes concurrent additions and keeps availability within capacity', async () => {
    const responses = await Promise.all(Array.from({ length: 20 }, () => addSeats({ seats: 1 })));
    expect(responses.every((response) => response.status === 200)).toBe(true);
    const inventory = await pool.query('SELECT capacity, available_seats FROM event_inventory WHERE event_id=$1', [eventId]);
    expect(inventory.rows[0]).toEqual({ capacity: 30, available_seats: 24 });
    expect(inventory.rows[0].available_seats).toBeLessThanOrEqual(inventory.rows[0].capacity);
    const outbox = await pool.query("SELECT count(*)::int AS count FROM outbox_events WHERE event_type='SeatsAdded'");
    expect(outbox.rows[0].count).toBe(20);
  });
});
