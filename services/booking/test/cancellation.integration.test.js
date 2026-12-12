const { createHmac, randomUUID } = require('node:crypto');
const http = require('node:http');
const { Pool } = require('pg');
const request = require('supertest');
const { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } = require('@jest/globals');
const { createApp } = require('../src/app');
const { BookingTransaction } = require('../src/modules/bookings/infrastructure/booking-transaction');
const { CreateBookingUseCase } = require('../src/modules/bookings/application/create-booking.use-case');
const { CancelBookingUseCase } = require('../src/modules/bookings/application/cancel-booking.use-case');
const { PostgresBookingRepository } = require('../src/modules/bookings/infrastructure/postgres-booking.repository');
const { TokenService } = require('../src/platform/token.service');
const outboxRepository = require('../src/modules/messaging/infrastructure/outbox.repository');
const { closePool, getPool, resetDb } = require('./helpers/db');
const { buildContainer: buildInventoryContainer } = require('../../inventory/src/container');
const { createApp: createInventoryApp } = require('../../inventory/src/app');

const eventId = 'b0000000-0000-4000-8000-000000000001';
const futureStartsAt = '2035-06-15T18:00:00.000Z';
const jwtSecret = 'booking-cancellation-test-secret-with-more-than-32-characters';
const inventoryServiceToken = 'inventory-cancel-service-token-at-least-32-chars';

function createAccessToken(userId, role = 'customer') {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const header = encode({ alg: 'HS256', typ: 'JWT' });
  const payload = encode({
    sub: userId,
    role,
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

function createInventoryClient() {
  return {
    async reserve({ eventId: targetEventId, reservationId, tickets }) {
      const response = await fetch(`${inventoryUrl}/internal/v1/inventory/reservations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Service-Token': inventoryServiceToken },
        body: JSON.stringify({ eventId: targetEventId, reservationId, tickets }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const error = new Error(payload.message || 'Inventory reservation failed.');
        error.code = payload.code;
        error.httpStatus = response.status;
        throw error;
      }
      return payload;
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

async function createHarness({ clockDate = '2035-01-01T00:00:00.000Z', outbox = outboxRepository } = {}) {
  const clock = { now: jest.fn(() => new Date(clockDate)) };
  const bookingRepository = new PostgresBookingRepository();
  const transaction = new BookingTransaction(getPool());
  const inventoryClient = createInventoryClient();
  const createBooking = new CreateBookingUseCase({
    bookingRepository,
    outboxRepository: outbox,
    transaction,
    catalogClient: { getBookingQuote: jest.fn(async () => ({
      id: eventId, name: 'Summer Sounds', eventCode: 'SUMMER35', startsAt: futureStartsAt,
      unitPriceMinor: 150000, currency: 'INR', status: 'active',
    })) },
    inventoryClient,
    clock,
    maxTicketsPerBooking: 10,
  });
  const cancelBooking = new CancelBookingUseCase({
    bookingRepository,
    outboxRepository: outbox,
    transaction,
    inventoryClient,
    clock,
  });
  const app = createApp({
    serviceToken: 'booking-cancel-internal-token',
    pool: getPool(),
    bookingRepository,
    tokenService: new TokenService({
      secret: jwtSecret, issuer: 'booking-tests', audience: 'event-ticket-client', clock,
    }),
    useCases: { createBooking, cancelBooking },
  });

  function customer(role = 'customer') {
    const userId = randomUUID();
    return { userId, token: createAccessToken(userId, role) };
  }

  async function seedBooking({ owner, tickets = 2, startsAt = futureStartsAt } = {}) {
    const user = owner || customer();
    const reservationId = randomUUID();
    await inventoryPool.query(
      'INSERT INTO event_inventory (event_id, capacity, available_seats) VALUES ($1, 10, $2)',
      [eventId, 10 - tickets],
    );
    await inventoryPool.query(`
      INSERT INTO event_catalog_projection
        (event_id,event_code,name,description,venue,category,starts_at,unit_price_minor,currency,status)
      VALUES ($1,'SUMMER35','Summer Sounds','','Central Grounds','Music',$2,150000,'INR','active')
    `, [eventId, startsAt]);
    await inventoryPool.query(`
      INSERT INTO inventory_reservations (reservation_id,event_id,tickets,status)
      VALUES ($1,$2,$3,'reserved')
    `, [reservationId, eventId, tickets]);
    const inserted = await getPool().query(`
      INSERT INTO bookings
        (event_id,user_id,tickets,unit_price_minor,total_price_minor,currency,status,booked_at,
         cancelled_at,reservation_id,event_name,event_code,starts_at)
      VALUES ($1,$2,$3,1250,$4,'INR','confirmed',$5,NULL,$6,'Summer Sounds','SUMMER35',$7)
      RETURNING id
    `, [eventId, user.userId, tickets, 1250 * tickets, '2035-01-01T01:00:00.000Z', reservationId, startsAt]);
    return { ...user, bookingId: inserted.rows[0].id, reservationId, tickets };
  }

  function cancel(token, bookingId) {
    return request(app).post(`/api/bookings/${bookingId}/cancel`).set('Authorization', `Bearer ${token}`);
  }

  return { app, cancel, clock, customer, seedBooking, inventoryClient };
}

async function stateFor(bookingId) {
  const booking = await getPool().query(
    'SELECT status, cancelled_at, unit_price_minor, total_price_minor, booked_at FROM bookings WHERE id=$1',
    [bookingId],
  );
  const inventory = await inventoryPool.query(
    'SELECT capacity, available_seats FROM event_inventory WHERE event_id=$1', [eventId],
  );
  const outbox = await getPool().query(
    "SELECT count(*)::int AS count FROM outbox_events WHERE event_type='BookingCancelled' AND aggregate_id=$1",
    [bookingId],
  );
  return { booking: booking.rows[0], inventory: inventory.rows[0], outbox: outbox.rows[0].count };
}

beforeAll(async () => {
  inventoryPool = new Pool({ connectionString: process.env.INVENTORY_TEST_DATABASE_URL, max: 30 });
  const inventoryContainer = buildInventoryContainer({
    pool: inventoryPool,
    serviceToken: inventoryServiceToken,
    tokenService: { verify: () => null },
  });
  inventoryServer = http.createServer(createInventoryApp(inventoryContainer));
  await new Promise((resolve) => inventoryServer.listen(0, '127.0.0.1', resolve));
  inventoryUrl = `http://127.0.0.1:${inventoryServer.address().port}`;
});

beforeEach(async () => {
  await resetDb();
  await inventoryPool.query(
    'TRUNCATE TABLE audit_log, processed_events, outbox_events, inventory_reservations, event_inventory, event_catalog_projection RESTART IDENTITY CASCADE',
  );
});

afterEach(async () => {
  const inventory = await inventoryPool.query('SELECT capacity, available_seats FROM event_inventory WHERE event_id=$1', [eventId]);
  if (inventory.rowCount) {
    const bookings = await getPool().query(
      "SELECT coalesce(sum(tickets),0)::int AS tickets FROM bookings WHERE event_id=$1 AND status='confirmed'",
      [eventId],
    );
    expect(inventory.rows[0].available_seats).toBe(inventory.rows[0].capacity - bookings.rows[0].tickets);
  }
});

afterAll(async () => {
  if (inventoryServer) await new Promise((resolve) => inventoryServer.close(resolve));
  if (inventoryPool) await inventoryPool.end();
  await closePool();
});

describe('POST /api/bookings/:id/cancel', () => {
  it('cancels an owned booking, restores its seats and preserves its price and booked time', async () => {
    const harness = await createHarness();
    const booking = await harness.seedBooking({ tickets: 2 });
    const response = await harness.cancel(booking.token, booking.bookingId);
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ id: booking.bookingId, status: 'cancelled', tickets: 2 });
    const state = await stateFor(booking.bookingId);
    expect(state.booking).toMatchObject({ status: 'cancelled', unit_price_minor: '1250', total_price_minor: '2500' });
    expect(state.booking.booked_at.toISOString()).toBe('2035-01-01T01:00:00.000Z');
    expect(state.inventory.available_seats).toBe(10);
    expect(state.outbox).toBe(1);
  });

  it.each([
    ['at the exact event start', futureStartsAt],
    ['after the event starts', '2035-06-15T18:00:00.001Z'],
  ])('rejects cancellation %s', async (_label, now) => {
    const harness = await createHarness({ clockDate: now });
    const booking = await harness.seedBooking();
    const response = await harness.cancel(booking.token, booking.bookingId);
    expect(response.status).toBe(409);
    expect(response.body.code).toBe('EVENT_STARTED');
    expect((await stateFor(booking.bookingId)).booking.status).toBe('confirmed');
  });

  it('allows cancellation for a soft-deleted event before its start', async () => {
    const harness = await createHarness();
    const booking = await harness.seedBooking();
    await inventoryPool.query("UPDATE event_catalog_projection SET status='deleted' WHERE event_id=$1", [eventId]);
    const response = await harness.cancel(booking.token, booking.bookingId);
    expect(response.status).toBe(200);
    expect((await stateFor(booking.bookingId)).inventory.available_seats).toBe(10);
  });

  it('rejects a second cancellation without restoring seats again', async () => {
    const harness = await createHarness();
    const booking = await harness.seedBooking();
    expect((await harness.cancel(booking.token, booking.bookingId)).status).toBe(200);
    const response = await harness.cancel(booking.token, booking.bookingId);
    expect(response.status).toBe(409);
    expect(response.body.code).toBe('ALREADY_CANCELLED');
    expect((await stateFor(booking.bookingId)).inventory.available_seats).toBe(10);
  });

  it('rejects non-owners, including admins, without changing state', async () => {
    const harness = await createHarness();
    const booking = await harness.seedBooking();
    for (const role of ['customer', 'admin']) {
      const response = await harness.cancel(harness.customer(role).token, booking.bookingId);
      expect(response.status).toBe(403);
      expect(response.body.code).toBe('NOT_BOOKING_OWNER');
    }
    expect((await stateFor(booking.bookingId)).booking.status).toBe('confirmed');
    expect((await stateFor(booking.bookingId)).inventory.available_seats).toBe(8);
  });

  it('returns 404 for an unknown booking and 400 for an invalid UUID', async () => {
    const harness = await createHarness();
    const owner = harness.customer();
    const missing = await harness.cancel(owner.token, 'b0000000-0000-4000-8000-000000000099');
    const invalid = await harness.cancel(owner.token, 'not-a-uuid');
    expect(missing.status).toBe(404);
    expect(missing.body.code).toBe('BOOKING_NOT_FOUND');
    expect(invalid.status).toBe(400);
    expect(invalid.body.code).toBe('VALIDATION_ERROR');
  });

  it('retries a failed Booking finalization after Inventory release without double-restoring seats', async () => {
    const failingOutbox = { add: jest.fn(async () => { throw new Error('outbox unavailable'); }) };
    const harness = await createHarness({ outbox: failingOutbox });
    const booking = await harness.seedBooking();
    const failed = await harness.cancel(booking.token, booking.bookingId);
    expect(failed.status).toBe(500);
    expect((await stateFor(booking.bookingId)).booking.status).toBe('confirmed');
    expect((await stateFor(booking.bookingId)).inventory.available_seats).toBe(10);

    const retryHarness = await createHarness();
    const retried = await retryHarness.cancel(booking.token, booking.bookingId);
    expect(retried.status).toBe(200);
    expect((await stateFor(booking.bookingId)).inventory.available_seats).toBe(10);
    expect((await stateFor(booking.bookingId)).outbox).toBe(1);
  });

  it('allows exactly one of 20 parallel cancellations to complete', async () => {
    const harness = await createHarness();
    const booking = await harness.seedBooking({ tickets: 3 });
    const results = await Promise.all(Array.from({ length: 20 }, () => harness.cancel(booking.token, booking.bookingId)));
    expect(results.filter((response) => response.status === 200)).toHaveLength(1);
    expect(results.filter((response) => response.status === 409 && response.body.code === 'ALREADY_CANCELLED')).toHaveLength(19);
    expect((await stateFor(booking.bookingId)).inventory.available_seats).toBe(10);
    expect((await stateFor(booking.bookingId)).outbox).toBe(1);
  });

  it('keeps inventory consistent when booking and cancelling race on one event', async () => {
    const harness = await createHarness();
    const booking = await harness.seedBooking({ tickets: 2 });
    const [cancelled, booked] = await Promise.all([
      harness.cancel(booking.token, booking.bookingId),
      request(harness.app).post(`/api/events/${eventId}/book`)
        .set('Authorization', `Bearer ${harness.customer().token}`)
        .set('Idempotency-Key', 'race-booking-key')
        .send({ tickets: 1 }),
    ]);
    expect(cancelled.status).toBe(200);
    expect(booked.status).toBe(201);
    const inventory = await inventoryPool.query('SELECT capacity, available_seats FROM event_inventory WHERE event_id=$1', [eventId]);
    const confirmed = await getPool().query(
      "SELECT coalesce(sum(tickets),0)::int AS tickets FROM bookings WHERE event_id=$1 AND status='confirmed'",
      [eventId],
    );
    expect(inventory.rows[0].available_seats).toBe(inventory.rows[0].capacity - confirmed.rows[0].tickets);
  });

  it('requires authentication', async () => {
    const harness = await createHarness();
    const response = await request(harness.app).post('/api/bookings/b0000000-0000-4000-8000-000000000001/cancel');
    expect(response.status).toBe(401);
    expect(response.body.code).toBe('UNAUTHENTICATED');
  });
});
