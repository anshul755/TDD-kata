const request = require('supertest');
const { afterAll, beforeEach, describe, expect, it } = require('@jest/globals');
const { createApp } = require('../src/app');
const { buildContainer } = require('../src/container');
const { closeTestPool, getTestPool, resetDb } = require('./helpers/db');

const pool = getTestPool();
const app = createApp(buildContainer({ pool, serviceToken: 'service-token-for-tests' }));

beforeEach(() => resetDb(pool));
afterAll(() => closeTestPool());

describe('Inventory initialization service contract', () => {
  it('requires the service token', async () => {
    const response = await request(app).post('/internal/v1/inventory/events').send({
      eventId: '00000000-0000-4000-8000-000000000001',
      capacity: 10,
    });
    expect(response.status).toBe(401);
    expect(response.body.code).toBe('UNAUTHENTICATED');
  });

  it('initializes event inventory in its own database', async () => {
    const eventId = '00000000-0000-4000-8000-000000000001';
    const response = await request(app)
      .post('/internal/v1/inventory/events')
      .set('X-Service-Token', 'service-token-for-tests')
      .send({ eventId, capacity: 10 });
    expect(response.status).toBe(204);
    const result = await pool.query('SELECT capacity, available_seats FROM event_inventory WHERE event_id = $1', [eventId]);
    expect(result.rows).toEqual([{ capacity: 10, available_seats: 10 }]);
  });

  it('deletes only the inventory row for a saga compensation', async () => {
    const eventId = '00000000-0000-4000-8000-000000000001';
    await pool.query('INSERT INTO event_inventory (event_id, capacity, available_seats) VALUES ($1, 10, 10)', [eventId]);
    const response = await request(app)
      .delete(`/internal/v1/inventory/events/${eventId}`)
      .set('X-Service-Token', 'service-token-for-tests');
    expect(response.status).toBe(204);
    const result = await pool.query('SELECT count(*)::int AS count FROM event_inventory');
    expect(result.rows[0].count).toBe(0);
  });

  it('returns live batch availability from its database', async () => {
    const eventId = '00000000-0000-4000-8000-000000000002';
    await pool.query('INSERT INTO event_inventory(event_id, capacity, available_seats) VALUES($1, 12, 8)', [eventId]);
    const read = () => request(app).get('/internal/v1/inventory/events').query({ eventIds: eventId })
      .set('X-Service-Token', 'service-token-for-tests');
    expect((await read()).body).toEqual({ items: [{ eventId, capacity: 12, availableSeats: 8 }] });
    await pool.query('UPDATE event_inventory SET available_seats = 3 WHERE event_id = $1', [eventId]);
    expect((await read()).body.items[0].availableSeats).toBe(3);
  });
});
