const { randomUUID } = require('node:crypto');
const { afterAll, beforeEach, describe, expect, it } = require('@jest/globals');
const { closeTestPool, getTestPool, resetDb } = require('./helpers/db');

const pool = getTestPool();

beforeEach(() => resetDb(pool));
afterAll(() => closeTestPool());

async function insertInventory(capacity, availableSeats, eventId = randomUUID()) {
  return pool.query(
    'INSERT INTO event_inventory (event_id, capacity, available_seats) VALUES ($1, $2, $3)',
    [eventId, capacity, availableSeats],
  );
}

describe('Inventory schema constraints', () => {
  it('rejects negative capacity', async () => {
    await expect(insertInventory(-1, 0)).rejects.toMatchObject({ code: '23514' });
  });

  it('rejects negative available seats', async () => {
    await expect(insertInventory(10, -1)).rejects.toMatchObject({ code: '23514' });
  });

  it('rejects available seats greater than capacity', async () => {
    await expect(insertInventory(10, 11)).rejects.toMatchObject({ code: '23514' });
  });

  it('rejects duplicate event inventory rows', async () => {
    const eventId = randomUUID();
    await insertInventory(10, 10, eventId);
    await expect(insertInventory(12, 12, eventId)).rejects.toMatchObject({ code: '23505' });
  });
});

describe('PostgresInventoryRepository', () => {
  it('initializes inventory using the caller transaction client', async () => {
    const { PostgresInventoryRepository } = require('../src/modules/inventory/infrastructure/postgres-inventory.repository');
    const eventId = randomUUID();
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await new PostgresInventoryRepository().insert(client, { eventId, capacity: 7 });
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    const result = await pool.query('SELECT capacity, available_seats FROM event_inventory WHERE event_id = $1', [eventId]);
    expect(result.rows).toEqual([{ capacity: 7, available_seats: 7 }]);
  });
});

describe('Inventory outbox transaction', () => {
  it('persists a SeatsAdded event only when the local transaction commits', async () => {
    const { buildEvent } = require('../src/modules/messaging/domain/event-envelope');
    const { add } = require('../src/modules/messaging/infrastructure/outbox.repository');
    const envelope = buildEvent('SeatsAdded', randomUUID(), { seats: 4 }, {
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
    const result = await pool.query('SELECT aggregate_type, event_type FROM outbox_events');
    expect(result.rows).toEqual([{ aggregate_type: 'event', event_type: 'SeatsAdded' }]);
  });
});
