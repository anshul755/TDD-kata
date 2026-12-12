const { randomUUID } = require('node:crypto');
const { afterAll, beforeEach, describe, expect, it } = require('@jest/globals');
const { closeTestPool, getTestPool, resetDb } = require('./helpers/db');

const pool = getTestPool();

beforeEach(() => resetDb(pool));
afterAll(() => closeTestPool());

async function insertEvent(overrides = {}) {
  const event = {
    eventCode: 'SUMMER26',
    name: 'Summer Sounds',
    venue: 'City Hall',
    category: 'Music',
    startsAt: '2027-06-15T18:00:00Z',
    unitPriceMinor: 150000,
    ...overrides,
  };
  return pool.query(
    `INSERT INTO events (event_code, name, venue, category, starts_at, unit_price_minor, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
    [event.eventCode, event.name, event.venue, event.category, event.startsAt, event.unitPriceMinor, event.status || 'active'],
  );
}

describe('Event Catalog schema constraints', () => {
  it('rejects duplicate event codes', async () => {
    await insertEvent();
    await expect(insertEvent()).rejects.toMatchObject({ code: '23505' });
  });

  it('rejects negative prices', async () => {
    await expect(insertEvent({ unitPriceMinor: -1 })).rejects.toMatchObject({ code: '23514' });
  });

  it('rejects unsupported event statuses', async () => {
    await expect(insertEvent({ status: 'draft' })).rejects.toMatchObject({ code: '23514' });
  });
});

describe('Event Catalog outbox transaction', () => {
  it('persists one event when the caller transaction commits', async () => {
    const { buildEvent } = require('../src/modules/messaging/domain/event-envelope');
    const { add } = require('../src/modules/messaging/infrastructure/outbox.repository');
    const envelope = buildEvent('EventCreated', randomUUID(), { name: 'Summer Sounds' }, {
      correlationId: 'req-1',
      clock: { now: () => new Date('2027-01-02T03:04:05.000Z') },
    });
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await add(client, envelope);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    const result = await pool.query('SELECT id, aggregate_type, event_type FROM outbox_events');
    expect(result.rows).toEqual([{ id: envelope.eventId, aggregate_type: 'event', event_type: 'EventCreated' }]);
  });

  it('persists no event when the caller transaction rolls back', async () => {
    const { buildEvent } = require('../src/modules/messaging/domain/event-envelope');
    const { add } = require('../src/modules/messaging/infrastructure/outbox.repository');
    const envelope = buildEvent('EventCreated', randomUUID(), { name: 'Summer Sounds' }, {
      clock: { now: () => new Date('2027-01-02T03:04:05.000Z') },
    });
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await add(client, envelope);
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
    const result = await pool.query('SELECT count(*)::int AS count FROM outbox_events');
    expect(result.rows[0].count).toBe(0);
  });
});
