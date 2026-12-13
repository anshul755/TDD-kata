const { randomUUID } = require('node:crypto');
const path = require('node:path');
const { Pool } = require(require.resolve('pg', {
  paths: [path.resolve(__dirname, '../../services/event-catalog')],
}));
const Redis = require(require.resolve('ioredis', {
  paths: [path.resolve(__dirname, '../../services/event-catalog')],
}));

async function seedEvent({
  eventCode,
  name,
  startsAt = '2099-06-15T18:00:00.000Z',
  unitPriceMinor = 5000,
  capacity = 10,
  availableSeats = capacity,
  venue = 'E2E Hall',
  category = 'Theatre',
  description = 'Playwright seeded event',
}) {
  const eventId = randomUUID();
  const catalogPool = new Pool({ connectionString: process.env.CATALOG_TEST_DATABASE_URL });
  const inventoryPool = new Pool({ connectionString: process.env.INVENTORY_TEST_DATABASE_URL });
  const redis = new Redis(process.env.REDIS_URL);
  try {
    await catalogPool.query(
      `INSERT INTO events
         (id, event_code, name, description, venue, category, starts_at, unit_price_minor, currency, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'INR', 'active')`,
      [eventId, eventCode, name, description, venue, category, startsAt, unitPriceMinor],
    );
    await inventoryPool.query(
      'INSERT INTO event_inventory (event_id, capacity, available_seats) VALUES ($1, $2, $3)',
      [eventId, capacity, availableSeats],
    );
    await inventoryPool.query(
      `INSERT INTO event_catalog_projection
         (event_id, event_code, name, description, venue, category, starts_at,
          unit_price_minor, currency, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'INR', 'active')`,
      [eventId, eventCode, name, description, venue, category, startsAt, unitPriceMinor],
    );
    await redis.incr('catalog:version');
    return { id: eventId, eventCode, name, startsAt, unitPriceMinor, capacity, availableSeats };
  } finally {
    redis.disconnect();
    await Promise.all([catalogPool.end(), inventoryPool.end()]);
  }
}

module.exports = { seedEvent };
