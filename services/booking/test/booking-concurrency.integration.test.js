const { createHmac, randomUUID } = require('node:crypto');
const http = require('node:http');
const { Pool } = require('pg');
const request = require('supertest');
const { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } = require('@jest/globals');
const { createApp } = require('../src/app');
const { BookingTransaction } = require('../src/modules/bookings/infrastructure/booking-transaction');
const { CreateBookingUseCase } = require('../src/modules/bookings/application/create-booking.use-case');
const { PostgresBookingRepository } = require('../src/modules/bookings/infrastructure/postgres-booking.repository');
const { TokenService } = require('../src/platform/token.service');
const outboxRepository = require('../src/modules/messaging/infrastructure/outbox.repository');
const { closePool, getPool, resetDb } = require('./helpers/db');
const { buildContainer: buildInventoryContainer } = require('../../inventory/src/container');
const { createApp: createInventoryApp } = require('../../inventory/src/app');

const eventId = 'a0000000-0000-4000-8000-000000000001';
const futureStartsAt = '2035-06-15T18:00:00.000Z';
const jwtSecret = 'booking-concurrency-test-secret-with-more-than-32-characters';

function createAccessToken(userId) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const header = encode({ alg: 'HS256', typ: 'JWT' });
  const payload = encode({
    sub: userId,
    role: 'customer',
    iss: 'booking-tests',
    aud: 'event-ticket-client',
    iat: Math.floor(Date.parse('2035-01-01T00:00:00.000Z') / 1000),
    exp: Math.floor(Date.parse('2036-01-01T00:00:00.000Z') / 1000),
  });
  const signature = createHmac('sha256', jwtSecret).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${signature}`;
}

let inventoryPool;
let inventoryServer;
let inventoryUrl;
const inventoryServiceToken = 'inventory-test-service-token-at-least-32-chars';

function createInventoryReservationClient() {
  return {
    async reserve({ eventId: reservedEventId, reservationId, tickets }) {
      const response = await fetch(`${inventoryUrl}/internal/v1/inventory/reservations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Service-Token': inventoryServiceToken },
        body: JSON.stringify({ eventId: reservedEventId, reservationId, tickets }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        const error = new Error(body.message || 'Inventory reservation failed.');
        error.code = body.code;
        error.httpStatus = response.status;
        throw error;
      }
      return body;
    },
    async release({ reservationId }) {
      const response = await fetch(`${inventoryUrl}/internal/v1/inventory/reservations/${reservationId}`, {
        method: 'DELETE',
        headers: { 'X-Service-Token': inventoryServiceToken },
      });
      if (!response.ok) throw new Error('Inventory release failed.');
    },
  };
}

async function createAppHarness({ seats = 10, quoteProvider } = {}) {
  await inventoryPool.query(
    'INSERT INTO event_inventory (event_id, capacity, available_seats) VALUES ($1, $2, $2)',
    [eventId, seats],
  );
  await inventoryPool.query(
    `INSERT INTO event_catalog_projection
      (event_id,event_code,name,description,venue,category,starts_at,unit_price_minor,currency,status)
     VALUES ($1,'SUMMER35','Summer Sounds','','Central Grounds','Music',$2,150000,'INR','active')`,
    [eventId, futureStartsAt],
  );
  const inventoryClient = createInventoryReservationClient();
  const repository = new PostgresBookingRepository();
  const clock = { now: () => new Date('2035-01-01T00:00:00.000Z') };
  const createBooking = new CreateBookingUseCase({
    bookingRepository: repository,
    outboxRepository,
    transaction: new BookingTransaction(getPool()),
    catalogClient: { getBookingQuote: quoteProvider || jest.fn(async () => ({
      id: eventId,
      name: 'Summer Sounds',
      eventCode: 'SUMMER35',
      startsAt: futureStartsAt,
      unitPriceMinor: 150000,
      currency: 'INR',
      status: 'active',
    })) },
    inventoryClient,
    clock,
    maxTicketsPerBooking: 10,
  });
  const app = createApp({
    serviceToken: 'booking-internal-token',
    pool: getPool(),
    bookingRepository: repository,
    tokenService: new TokenService({
      secret: jwtSecret,
      issuer: 'booking-tests',
      audience: 'event-ticket-client',
      clock,
    }),
    useCases: { createBooking },
  });

  function createCustomer() {
    const userId = randomUUID();
    const token = createAccessToken(userId);
    return { userId, token };
  }

  function book(token, tickets = 1, key = randomUUID()) {
    return request(app).post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', key)
      .send({ tickets });
  }

  return { app, book, createCustomer, inventoryClient };
}

async function inventoryState() {
  const result = await inventoryPool.query(`
    SELECT i.capacity, i.available_seats,
           coalesce(sum(r.tickets) FILTER (WHERE r.status = 'reserved'), 0)::int AS reserved
      FROM event_inventory i LEFT JOIN inventory_reservations r ON r.event_id = i.event_id
     WHERE i.event_id = $1 GROUP BY i.event_id
  `, [eventId]);
  return result.rows[0];
}

async function bookingCounts() {
  const result = await getPool().query(`
    SELECT
      (SELECT count(*)::int FROM bookings WHERE status = 'confirmed') AS confirmed,
      (SELECT coalesce(sum(tickets), 0)::int FROM bookings WHERE status = 'confirmed') AS tickets,
      (SELECT count(*)::int FROM outbox_events WHERE event_type = 'BookingConfirmed') AS outbox
  `);
  return result.rows[0];
}

async function assertBookingIntegrity() {
  const { rows } = await getPool().query(`
    SELECT coalesce(sum(tickets), 0)::int AS confirmed
      FROM bookings WHERE event_id = $1 AND status = 'confirmed'
  `, [eventId]);
  const inventory = await inventoryState();
  expect(inventory.available_seats).toBe(inventory.capacity - inventory.reserved);
  expect(rows[0].confirmed).toBe(inventory.reserved);
  expect(inventory.reserved).toBeLessThanOrEqual(inventory.capacity);
}

beforeAll(async () => {
  inventoryPool = new Pool({ connectionString: process.env.INVENTORY_TEST_DATABASE_URL, max: 30 });
  const tokenService = { verify: () => null };
  const inventoryContainer = buildInventoryContainer({
    pool: inventoryPool,
    serviceToken: inventoryServiceToken,
    tokenService,
  });
  inventoryServer = http.createServer(createInventoryApp(inventoryContainer));
  await new Promise((resolve) => inventoryServer.listen(0, '127.0.0.1', resolve));
  inventoryUrl = `http://127.0.0.1:${inventoryServer.address().port}`;
});
beforeEach(async () => {
  await resetDb();
  await inventoryPool.query('TRUNCATE TABLE audit_log, processed_events, outbox_events, inventory_reservations, event_inventory, event_catalog_projection RESTART IDENTITY CASCADE');
});
afterEach(async () => {
  const seededEvent = await inventoryPool.query('SELECT 1 FROM event_inventory WHERE event_id = $1', [eventId]);
  if (seededEvent.rowCount) await assertBookingIntegrity();
});
afterAll(async () => {
  if (inventoryServer) await new Promise((resolve) => inventoryServer.close(resolve));
  if (inventoryPool) await inventoryPool.end();
  await closePool();
});

describe('Booking concurrency and inventory integrity', () => {
  it('allows only 10 of 100 concurrent customers to book 10 seats', async () => {
    const { book, createCustomer } = await createAppHarness({ seats: 10 });
    const results = await Promise.all(Array.from({ length: 100 }, () => {
      const customer = createCustomer();
      return book(customer.token);
    }));

    expect(results.filter((response) => response.status === 201)).toHaveLength(10);
    expect(results.filter((response) => response.status === 409 && response.body.code === 'INSUFFICIENT_SEATS')).toHaveLength(90);
    expect((await inventoryState()).available_seats).toBe(0);
    expect(await bookingCounts()).toEqual({ confirmed: 10, tickets: 10, outbox: 10 });
    await assertBookingIntegrity();
  });

  it('allows exactly one of two customers to reserve the last seat', async () => {
    const { book, createCustomer } = await createAppHarness({ seats: 1 });
    const [first, second] = [createCustomer(), createCustomer()];
    const results = await Promise.all([book(first.token), book(second.token)]);
    expect(results.filter((response) => response.status === 201)).toHaveLength(1);
    expect(results.filter((response) => response.status === 409 && response.body.code === 'INSUFFICIENT_SEATS')).toHaveLength(1);
    await assertBookingIntegrity();
  });

  it('deduplicates 20 parallel requests from one user with the same key', async () => {
    const { book, createCustomer } = await createAppHarness({ seats: 20 });
    const customer = createCustomer();
    const responses = await Promise.all(Array.from({ length: 20 }, () => book(customer.token, 1, 'shared-idempotency-key')));
    const successful = responses.filter((response) => response.status === 201);
    expect(successful).toHaveLength(20);
    expect(new Set(successful.map((response) => response.body.id)).size).toBe(1);
    expect(await bookingCounts()).toEqual({ confirmed: 1, tickets: 1, outbox: 1 });
    expect((await inventoryState()).available_seats).toBe(19);
  });

  it('stores a price from a valid concurrent Catalog quote snapshot for each booking', async () => {
    let currentPrice = 100;
    const seenPrices = new Set([currentPrice]);
    let reachedFirstWave;
    let releaseFirstWave;
    const firstWaveReached = new Promise((resolve) => { reachedFirstWave = resolve; });
    const firstWaveRelease = new Promise((resolve) => { releaseFirstWave = resolve; });
    let firstWaveCalls = 0;
    const quoteProvider = jest.fn(async () => {
      const unitPriceMinor = currentPrice;
      if (firstWaveCalls < 10) {
        firstWaveCalls += 1;
        if (firstWaveCalls === 10) reachedFirstWave();
        await firstWaveRelease;
      }
      return { id: eventId, name: 'Summer Sounds', eventCode: 'SUMMER35', startsAt: futureStartsAt,
        unitPriceMinor, currency: 'INR', status: 'active' };
    });
    const { book, createCustomer } = await createAppHarness({ seats: 100, quoteProvider });
    const firstWave = Array.from({ length: 10 }, () => createCustomer()).map((customer) => book(customer.token));
    const firstWaveRequests = Promise.all(firstWave);
    await firstWaveReached;
    currentPrice = 200;
    seenPrices.add(currentPrice);
    releaseFirstWave();
    const secondWave = Array.from({ length: 10 }, () => createCustomer()).map((customer) => book(customer.token));
    const results = [...await firstWaveRequests, ...await Promise.all(secondWave)];
    expect(results.every((response) => response.status === 201)).toBe(true);
    const stored = await getPool().query('SELECT tickets, unit_price_minor, total_price_minor FROM bookings');
    for (const row of stored.rows) {
      expect(Number(row.total_price_minor)).toBe(row.tickets * Number(row.unit_price_minor));
      expect(seenPrices.has(Number(row.unit_price_minor))).toBe(true);
    }
  });
});

describe('GET /api/bookings/me', () => {
  it('returns only the authenticated user bookings, newest first, including cancelled bookings', async () => {
    const { app, createCustomer } = await createAppHarness();
    const owner = createCustomer();
    const other = createCustomer();
    const pool = getPool();
    await pool.query(`
      INSERT INTO bookings (event_id,user_id,tickets,unit_price_minor,total_price_minor,currency,status,
        booked_at,cancelled_at,event_name,event_code,starts_at)
      VALUES
        ($1,$2,1,500,500,'INR','confirmed','2035-01-01T01:00:00Z',NULL,'Show A','SHOWA',$4),
        ($1,$2,2,500,1000,'INR','cancelled','2035-01-01T02:00:00Z','2035-01-01T03:00:00Z','Show B','SHOWB',$4),
        ($1,$3,1,500,500,'INR','confirmed','2035-01-01T04:00:00Z',NULL,'Private Show','PRIVATE',$4)
    `, [eventId, owner.userId, other.userId, futureStartsAt]);
    await inventoryPool.query(`
      INSERT INTO inventory_reservations (reservation_id, event_id, tickets, status)
      VALUES
        ('c0000000-0000-4000-8000-000000000001',$1,1,'reserved'),
        ('c0000000-0000-4000-8000-000000000002',$1,2,'released'),
        ('c0000000-0000-4000-8000-000000000003',$1,1,'reserved')
    `, [eventId]);
    await inventoryPool.query('UPDATE event_inventory SET available_seats = capacity - 2 WHERE event_id = $1', [eventId]);

    const response = await request(app).get('/api/bookings/me').set('Authorization', `Bearer ${owner.token}`);
    expect(response.status).toBe(200);
    expect(response.body.items).toHaveLength(2);
    expect(response.body.items.map((booking) => booking.eventName)).toEqual(['Show B', 'Show A']);
    expect(response.body.items[0]).toMatchObject({ status: 'cancelled', eventCode: 'SHOWB', startsAt: futureStartsAt });
    expect(JSON.stringify(response.body)).not.toContain('PRIVATE');
  });

  it('returns an empty list when the user has no bookings', async () => {
    const { app, createCustomer } = await createAppHarness();
    const customer = createCustomer();
    const response = await request(app).get('/api/bookings/me').set('Authorization', `Bearer ${customer.token}`);
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ items: [] });
  });

  it('requires authentication', async () => {
    const { app } = await createAppHarness();
    const response = await request(app).get('/api/bookings/me');
    expect(response.status).toBe(401);
    expect(response.body.code).toBe('UNAUTHENTICATED');
  });
});
