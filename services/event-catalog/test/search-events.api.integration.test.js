const request = require('supertest');
const { afterAll, beforeEach, describe, expect, it } = require('@jest/globals');
const { buildContainer } = require('../src/container');
const { createApp } = require('../src/app');
const { closeTestPool, getTestPool, resetDb } = require('./helpers/db');

class MutableClock {
  constructor(value) { this.set(value); }
  now() { return new Date(this.value.getTime()); }
  set(value) { this.value = new Date(value); }
}

const pool = getTestPool();
const clock = new MutableClock('2027-01-01T12:00:00.000Z');
const inventory = new Map();
const inventoryRepository = {
  initialize: async (eventId, capacity) => inventory.set(eventId, { capacity, availableSeats: capacity }),
  remove: async (eventId) => inventory.delete(eventId),
  get: async (eventId) => inventory.get(eventId),
  listAvailability: async (eventIds) => eventIds.map((eventId) => ({ eventId, ...inventory.get(eventId) })),
};
const tokenService = {
  verify(token) {
    if (token === 'customer-token') return { sub: 'customer-1', role: 'customer' };
    if (token === 'admin-token') return { sub: 'admin-1', role: 'admin' };
    throw new Error('Invalid token');
  },
};
const app = createApp(buildContainer({
  config: { requestIdHeader: 'x-request-id' },
  logger: { error: jest.fn() },
  pool,
  clock,
  inventoryRepository,
  bookingRepository: { countConfirmedBookings: async () => 0 },
  tokenService,
}));

const fixtures = [
  { code: 'SUMMER01', name: 'Summer Sounds', venue: 'Hall% One', category: 'Music', startsAt: '2027-01-02T00:00:00.000Z', price: 1000, capacity: 100, available: 90 },
  { code: 'WINTER01', name: 'Winter_Jazz', venue: 'Central Hall', category: 'music', startsAt: '2027-01-03T12:00:00.000Z', price: 2000, capacity: 100, available: 80 },
  { code: 'JAZZLATE1', name: 'Jazz Late', venue: 'Auditorium', category: 'Jazz', startsAt: '2027-01-03T18:00:00.000Z', price: 2000, capacity: 70, available: 60 },
  { code: 'ARTSHOW1', name: 'Art Show', venue: 'Museum', category: 'Art', startsAt: '2027-01-04T00:00:00.000Z', price: 3000, capacity: 50, available: 25 },
  { code: 'PERCENT1', name: '100% Live', venue: 'Club', category: 'Music', startsAt: '2027-01-05T00:00:00.000Z', price: 4000, capacity: 30, available: 20 },
  { code: 'ATNOW001', name: 'Starting Now', venue: 'Clock Tower', category: 'Music', startsAt: '2027-01-01T12:00:00.000Z', price: 500, capacity: 10, available: 10 },
  { code: 'PAST0001', name: 'Past Event', venue: 'Old Hall', category: 'Art', startsAt: '2026-12-31T23:59:59.999Z', price: 500, capacity: 10, available: 10 },
  { code: 'DELETED1', name: 'Deleted Event', venue: 'Old Hall', category: 'Art', startsAt: '2027-01-06T00:00:00.000Z', price: 500, capacity: 10, available: 10, status: 'deleted' },
];

async function insertFixture(fixture) {
  const result = await pool.query(
    `INSERT INTO events(event_code,name,venue,category,starts_at,unit_price_minor,status)
     VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [fixture.code, fixture.name, fixture.venue, fixture.category, fixture.startsAt, fixture.price, fixture.status || 'active'],
  );
  inventory.set(result.rows[0].id, { capacity: fixture.capacity, availableSeats: fixture.available });
  return { ...fixture, id: result.rows[0].id };
}

let seeded;
beforeEach(async () => {
  inventory.clear();
  clock.set('2027-01-01T12:00:00.000Z');
  await resetDb(pool);
  seeded = [];
  for (const fixture of fixtures) seeded.push(await insertFixture(fixture));
});
afterAll(() => closeTestPool());

async function search(query = {}) {
  return request(app).get('/api/events/search').set('Authorization', 'Bearer customer-token').query(query);
}

describe('GET /api/events and GET /api/events/search', () => {
  it('lists upcoming active events with page metadata and live inventory fields', async () => {
    const response = await request(app).get('/api/events').set('Authorization', 'Bearer customer-token');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ page: 1, pageSize: 20, total: 5 });
    expect(response.body.items.map((event) => event.name)).toEqual(['Summer Sounds', 'Winter_Jazz', 'Jazz Late', 'Art Show', '100% Live']);
    expect(response.body.items[0]).toMatchObject({ capacity: 100, availableSeats: 90 });
    expect(response.body.items.some((event) => ['Starting Now', 'Past Event', 'Deleted Event'].includes(event.name))).toBe(false);
  });

  it.each([
    [{ name: 'summer' }, ['Summer Sounds']],
    [{ venue: 'hall' }, ['Summer Sounds', 'Winter_Jazz']],
    [{ category: 'MUSIC' }, ['Summer Sounds', 'Winter_Jazz', '100% Live']],
    [{ dateFrom: '2027-01-03', dateTo: '2027-01-03' }, ['Winter_Jazz', 'Jazz Late']],
    [{ dateFrom: '2027-01-03T12:00:00Z' }, ['Winter_Jazz', 'Jazz Late', 'Art Show', '100% Live']],
    [{ dateTo: '2027-01-03' }, ['Summer Sounds', 'Winter_Jazz', 'Jazz Late']],
    [{ minPriceMinor: '2000' }, ['Winter_Jazz', 'Jazz Late', 'Art Show', '100% Live']],
    [{ maxPriceMinor: '2000' }, ['Summer Sounds', 'Winter_Jazz', 'Jazz Late']],
    [{ name: '%' }, ['100% Live']],
    [{ name: '_' }, ['Winter_Jazz']],
  ])('filters by %j', async (query, expectedNames) => {
    const response = await search(query);
    expect(response.status).toBe(200);
    expect(response.body.items.map((event) => event.name)).toEqual(expectedNames);
  });

  it('combines filters with AND and includes exact price and date boundaries', async () => {
    const response = await search({
      category: 'music', venue: 'hall', dateFrom: '2027-01-02', dateTo: '2027-01-03',
      minPriceMinor: '1000', maxPriceMinor: '2000',
    });
    expect(response.body.items.map((event) => event.name)).toEqual(['Summer Sounds', 'Winter_Jazz']);
  });

  it('sorts by price descending and then id ascending for ties', async () => {
    const response = await search({ sortBy: 'price', order: 'desc' });
    expect(response.body.items.map((event) => event.unitPriceMinor)).toEqual([4000, 3000, 2000, 2000, 1000]);
    const tiedItems = response.body.items.filter((event) => event.unitPriceMinor === 2000);
    expect(tiedItems.map((event) => event.id)).toEqual([...tiedItems.map((event) => event.id)].sort());
    const tied = await search({ sortBy: 'price' });
    const sorted = [...tied.body.items].sort((left, right) => left.unitPriceMinor - right.unitPriceMinor || left.id.localeCompare(right.id));
    expect(tied.body.items.map((event) => event.id)).toEqual(sorted.map((event) => event.id));
  });

  it('returns a stable page and total count independent of page size', async () => {
    const response = await search({ page: '2', pageSize: '2' });
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ page: 2, pageSize: 2, total: 5 });
    expect(response.body.items).toHaveLength(2);
  });

  it.each([
    [{ page: '0' }], [{ pageSize: '101' }], [{ minPriceMinor: '-1' }],
    [{ dateFrom: '2027-02-30' }], [{ dateFrom: '2027-01-04', dateTo: '2027-01-03' }],
    [{ minPriceMinor: '3000', maxPriceMinor: '2000' }], [{ sortBy: 'name' }], [{ order: 'up' }],
  ])('rejects invalid query %j', async (query) => {
    const response = await search(query);
    expect(response.status).toBe(400);
    expect(response.body.code).toBe('VALIDATION_ERROR');
  });

  it('requires authentication', async () => {
    const response = await request(app).get('/api/events/search');
    expect(response.status).toBe(401);
  });

  it('reads current availability from Inventory for every response', async () => {
    const event = seeded[0];
    let response = await search({ name: 'summer' });
    expect(response.body.items[0].availableSeats).toBe(90);
    inventory.set(event.id, { capacity: 100, availableSeats: 73 });
    response = await search({ name: 'summer' });
    expect(response.body.items[0].availableSeats).toBe(73);
  });
});
