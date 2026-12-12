const request = require('supertest');
const { afterAll, beforeEach, describe, expect, it } = require('@jest/globals');
const { createApp } = require('../src/app');
const {
  CreateBookingUseCase,
} = require('../src/modules/bookings/application/create-booking.use-case');
const {
  BookingTransaction,
} = require('../src/modules/bookings/infrastructure/booking-transaction');
const {
  PostgresBookingRepository,
} = require('../src/modules/bookings/infrastructure/postgres-booking.repository');
const outboxRepository = require('../src/modules/messaging/infrastructure/outbox.repository');
const { closePool, getPool, resetDb } = require('./helpers/db');
const {
  createRelayLoop,
  publishBatch,
} = require('../src/modules/messaging/infrastructure/outbox-relay');

const eventId = 'a0000000-0000-4000-8000-000000000001';
const userId = 'b0000000-0000-4000-8000-000000000001';
const eventQuote = {
  id: eventId,
  eventCode: 'SUMMER30',
  name: 'Summer Sounds',
  startsAt: '2030-06-15T18:00:00.000Z',
  unitPriceMinor: 150000,
  currency: 'INR',
  status: 'active',
};

function createInventoryClient({ availableSeats = 10 } = {}) {
  let remaining = availableSeats;
  const reservations = new Map();
  return {
    get availableSeats() {
      return remaining;
    },
    reserve: jest.fn(async ({ reservationId, tickets }) => {
      if (reservations.has(reservationId)) return reservations.get(reservationId);
      if (tickets > remaining) {
        const error = new Error('Not enough seats are available.');
        error.code = 'INSUFFICIENT_SEATS';
        error.httpStatus = 409;
        throw error;
      }
      remaining -= tickets;
      const result = { reservationId, availableSeats: remaining };
      reservations.set(reservationId, result);
      return result;
    }),
    release: jest.fn(async ({ reservationId, tickets }) => {
      if (reservations.has(reservationId)) {
        reservations.delete(reservationId);
        remaining += tickets;
      }
    }),
  };
}

function buildApp({
  quote = eventQuote,
  inventoryClient = createInventoryClient(),
  bookingRepository,
} = {}) {
  const repository = bookingRepository || new PostgresBookingRepository();
  const clock = { now: () => new Date('2030-01-01T00:00:00.000Z') };
  const useCase = new CreateBookingUseCase({
    bookingRepository: repository,
    outboxRepository,
    transaction: new BookingTransaction(getPool()),
    catalogClient: { getBookingQuote: jest.fn(async () => quote) },
    inventoryClient,
    clock,
    maxTicketsPerBooking: 10,
  });
  const app = createApp({
    serviceToken: 'booking-service-test-token',
    pool: getPool(),
    bookingRepository: repository,
    tokenService: {
      verify: (token) => (token === 'valid-token' ? { sub: userId, role: 'customer' } : null),
    },
    useCases: { createBooking: useCase },
  });
  return { app, inventoryClient, repository };
}

async function postBooking(app, body = { tickets: 2 }, key = 'booking-key-01') {
  let call = request(app)
    .post(`/api/events/${eventId}/book`)
    .set('Authorization', 'Bearer valid-token');
  if (key !== null) call = call.set('Idempotency-Key', key);
  return call.send(body);
}

async function rowCounts() {
  const result = await getPool().query(`
    SELECT
      (SELECT count(*)::int FROM bookings) AS bookings,
      (SELECT count(*)::int FROM outbox_events) AS outbox,
      (SELECT count(*)::int FROM idempotency_keys) AS idempotency
  `);
  return result.rows[0];
}

beforeEach(resetDb);
afterAll(closePool);

describe('POST /api/events/:id/book', () => {
  it('persists the confirmed booking snapshot, one outbox row, and reserves the requested seats', async () => {
    const { app, inventoryClient } = buildApp();
    const response = await postBooking(app);
    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      eventId,
      eventName: eventQuote.name,
      eventCode: eventQuote.eventCode,
      startsAt: eventQuote.startsAt,
      tickets: 2,
      unitPriceMinor: 150000,
      totalPriceMinor: 300000,
      currency: 'INR',
      status: 'confirmed',
      cancelledAt: null,
    });
    expect(inventoryClient.availableSeats).toBe(8);
    expect(await rowCounts()).toEqual({ bookings: 1, outbox: 1, idempotency: 1 });
    const stored = await getPool().query('SELECT * FROM bookings');
    expect(stored.rows[0]).toMatchObject({
      user_id: userId,
      event_id: eventId,
      tickets: 2,
      unit_price_minor: '150000',
      total_price_minor: '300000',
    });
  });

  it.each([[0], [-1], [1.5], ['2'], [11]])(
    'rejects invalid ticket count %p without side effects',
    async (tickets) => {
      const { app, inventoryClient } = buildApp();
      const response = await postBooking(app, { tickets });
      expect(response.status).toBe(400);
      expect(response.body.code).toBe('VALIDATION_ERROR');
      expect(inventoryClient.availableSeats).toBe(10);
      expect(await rowCounts()).toEqual({ bookings: 0, outbox: 0, idempotency: 0 });
    },
  );

  it('rejects more tickets than Inventory can reserve without local writes', async () => {
    const { app, inventoryClient } = buildApp({
      inventoryClient: createInventoryClient({ availableSeats: 1 }),
    });
    const response = await postBooking(app, { tickets: 2 });
    expect(response.status).toBe(409);
    expect(response.body.code).toBe('INSUFFICIENT_SEATS');
    expect(inventoryClient.availableSeats).toBe(1);
    expect(await rowCounts()).toEqual({ bookings: 0, outbox: 0, idempotency: 0 });
  });

  it.each([
    ['started', { ...eventQuote, startsAt: '2029-12-31T23:59:59.999Z' }],
    ['starting now', { ...eventQuote, startsAt: '2030-01-01T00:00:00.000Z' }],
    ['deleted', { ...eventQuote, status: 'deleted' }],
    ['unknown', null],
  ])('rejects %s events without writes', async (_scenario, quote) => {
    const { app, inventoryClient } = buildApp({ quote });
    const response = await postBooking(app);
    expect(response.status).toBe(quote?.status === 'deleted' || !quote ? 404 : 409);
    expect(response.body.code).toBe(
      quote?.status === 'deleted' || !quote ? 'EVENT_NOT_FOUND' : 'EVENT_STARTED',
    );
    expect(inventoryClient.availableSeats).toBe(10);
    expect(await rowCounts()).toEqual({ bookings: 0, outbox: 0, idempotency: 0 });
  });

  it('stores the Catalog price snapshot when the event price later changes', async () => {
    const quote = { ...eventQuote };
    const { app } = buildApp({ quote });
    const response = await postBooking(app, { tickets: 2 }, null);
    expect(response.status).toBe(201);
    quote.unitPriceMinor = 220000;
    const stored = await getPool().query(
      'SELECT unit_price_minor, total_price_minor FROM bookings',
    );
    expect(stored.rows[0]).toEqual({ unit_price_minor: '150000', total_price_minor: '300000' });
  });

  it('compensates Inventory and rolls back Booking rows when booking persistence fails', async () => {
    const inventoryClient = createInventoryClient();
    const repository = new PostgresBookingRepository();
    repository.insertBooking = jest.fn(async () => {
      throw new Error('forced booking insert failure');
    });
    const { app } = buildApp({ inventoryClient, bookingRepository: repository });
    const response = await postBooking(app);
    expect(response.status).toBe(500);
    expect(inventoryClient.availableSeats).toBe(10);
    expect(inventoryClient.release).toHaveBeenCalledTimes(1);
    expect(await rowCounts()).toEqual({ bookings: 0, outbox: 0, idempotency: 0 });
  });

  it('keeps booking successful while Kafka is down and publishes the committed outbox row after recovery', async () => {
    const { app } = buildApp();
    const producer = {
      send: jest
        .fn()
        .mockRejectedValueOnce(new Error('Kafka unavailable'))
        .mockResolvedValue(undefined),
    };
    const relay = createRelayLoop({
      publishBatch: () => publishBatch({ pool: getPool(), producer }),
      intervalMs: 5,
      logger: { error: jest.fn() },
    });
    relay.start();
    const response = await postBooking(app, { tickets: 1 }, null);
    expect(response.status).toBe(201);
    const deadline = Date.now() + 3000;
    let publishedAt = null;
    while (!publishedAt && Date.now() < deadline) {
      publishedAt = (await getPool().query('SELECT published_at FROM outbox_events')).rows[0]
        ?.published_at;
      if (!publishedAt) await new Promise((resolve) => setTimeout(resolve, 10));
    }
    await relay.stop();
    expect(producer.send).toHaveBeenCalledTimes(2);
    expect(publishedAt).not.toBeNull();
    expect(
      (await getPool().query('SELECT published_at FROM outbox_events')).rows[0].published_at,
    ).not.toBeNull();
  });

  it('replays a same-key response and rejects a changed payload', async () => {
    const { app, inventoryClient } = buildApp();
    const first = await postBooking(app, { tickets: 2 }, 'same-booking-key');
    const replay = await postBooking(app, { tickets: 2 }, 'same-booking-key');
    expect(first.status).toBe(201);
    expect(replay.status).toBe(201);
    expect(replay.body).toEqual(first.body);
    expect(replay.headers['idempotent-replayed']).toBe('true');
    expect(inventoryClient.availableSeats).toBe(8);
    expect(await rowCounts()).toEqual({ bookings: 1, outbox: 1, idempotency: 1 });

    const conflict = await postBooking(app, { tickets: 3 }, 'same-booking-key');
    expect(conflict.status).toBe(409);
    expect(conflict.body.code).toBe('IDEMPOTENCY_CONFLICT');
  });

  it('supports requests without an idempotency header', async () => {
    const { app } = buildApp();
    expect((await postBooking(app, { tickets: 1 }, null)).status).toBe(201);
    expect((await postBooking(app, { tickets: 1 }, null)).status).toBe(201);
    expect(await rowCounts()).toEqual({ bookings: 2, outbox: 2, idempotency: 0 });
  });

  it('requires authentication', async () => {
    const { app } = buildApp();
    const response = await request(app).post(`/api/events/${eventId}/book`).send({ tickets: 1 });
    expect(response.status).toBe(401);
    expect(response.body.code).toBe('UNAUTHENTICATED');
    expect(await rowCounts()).toEqual({ bookings: 0, outbox: 0, idempotency: 0 });
  });
});
