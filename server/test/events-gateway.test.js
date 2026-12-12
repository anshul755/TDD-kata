const request = require('supertest');
const pino = require('pino');
const { describe, expect, it } = require('@jest/globals');
const { createApp } = require('../src/app');
const { createEventCatalogRouter } = require('../src/routes/events');

function gateway(fetchImpl) {
  return createApp({
    config: { corsOrigins: [] },
    logger: pino({ level: 'silent' }),
    routers: [{
      path: '/api/events',
      router: createEventCatalogRouter({ baseUrl: 'http://catalog:4102', fetchImpl }),
    }],
  });
}

describe('API Gateway event creation route', () => {
  it('forwards the request and bearer token to Event Catalog and relays its response', async () => {
    const event = { id: 'event-1', eventCode: 'SUMMER26', capacity: 10, availableSeats: 10 };
    const fetchImpl = jest.fn().mockResolvedValue(new Response(JSON.stringify(event), {
      status: 201,
      headers: { 'content-type': 'application/json' },
    }));
    const app = gateway(fetchImpl);
    const response = await request(app)
      .post('/api/events')
      .set('Authorization', 'Bearer admin-token')
      .set('X-Request-Id', 'request-1')
      .send({ eventCode: 'SUMMER26', capacity: 10 });
    expect(response.status).toBe(201);
    expect(response.body).toEqual(event);
    expect(fetchImpl).toHaveBeenCalledWith('http://catalog:4102/api/events', expect.objectContaining({
      method: 'POST',
      headers: expect.objectContaining({ Authorization: 'Bearer admin-token', 'X-Request-Id': 'request-1' }),
      body: JSON.stringify({ eventCode: 'SUMMER26', capacity: 10 }),
    }));
  });

  it('relays downstream validation and authorization responses', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(new Response(JSON.stringify({
      code: 'FORBIDDEN', message: 'Administrator access is required.', requestId: 'request-2',
    }), { status: 403, headers: { 'content-type': 'application/json' } }));
    const response = await request(gateway(fetchImpl)).post('/api/events').send({});
    expect(response.status).toBe(403);
    expect(response.body.code).toBe('FORBIDDEN');
  });

  it('returns SERVICE_UNAVAILABLE when Event Catalog cannot be reached', async () => {
    const fetchImpl = jest.fn().mockRejectedValue(new Error('connection refused'));
    const response = await request(gateway(fetchImpl)).post('/api/events').send({});
    expect(response.status).toBe(503);
    expect(response.body.code).toBe('SERVICE_UNAVAILABLE');
  });
});

describe('API Gateway event mutation routes', () => {
  it('forwards PUT event updates preserving downstream status and response', async () => {
    const body = { eventCode: 'SUMMER27' };
    const fetchImpl = jest.fn().mockResolvedValue(new Response(JSON.stringify({ eventCode: 'SUMMER27' }), {
      status: 200, headers: { 'content-type': 'application/json' },
    }));
    const response = await request(gateway(fetchImpl)).put('/api/events/event-id').send(body);
    expect(response.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledWith('http://catalog:4102/api/events/event-id', expect.objectContaining({
      method: 'PUT', body: JSON.stringify(body),
    }));
  });

  it('forwards DELETE and preserves the no-content response', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(new Response(null, { status: 204 }));
    const response = await request(gateway(fetchImpl)).delete('/api/events/event-id');
    expect(response.status).toBe(204);
    expect(fetchImpl).toHaveBeenCalledWith('http://catalog:4102/api/events/event-id', expect.objectContaining({ method: 'DELETE' }));
  });
});

describe('API Gateway event discovery routes', () => {
  it('forwards list and search paths with query parameters and bearer token', async () => {
    const responseBody = { items: [], page: 1, pageSize: 20, total: 0 };
    const fetchImpl = jest.fn().mockImplementation(() => Promise.resolve(new Response(JSON.stringify(responseBody), {
      status: 200, headers: { 'content-type': 'application/json' },
    })));
    const app = gateway(fetchImpl);
    await request(app).get('/api/events').set('Authorization', 'Bearer user-token').expect(200);
    await request(app).get('/api/events/search?name=summer%25&minPriceMinor=100')
      .set('Authorization', 'Bearer user-token').expect(200);
    expect(fetchImpl.mock.calls[0][0]).toBe('http://catalog:4102/api/events');
    expect(fetchImpl.mock.calls[1][0]).toBe('http://catalog:4102/api/events/search?name=summer%25&minPriceMinor=100');
    expect(fetchImpl.mock.calls[1][1].headers.Authorization).toBe('Bearer user-token');
  });
});

describe('API Gateway add-seats route', () => {
  it('forwards add-seats requests to Inventory with bearer and request id', async () => {
    const event = { id: 'event-id', capacity: 20, availableSeats: 15 };
    const fetchImpl = jest.fn().mockResolvedValue(new Response(JSON.stringify(event), {
      status: 200, headers: { 'content-type': 'application/json' },
    }));
    const app = createApp({
      config: { corsOrigins: [] },
      logger: pino({ level: 'silent' }),
      routers: [{
        path: '/api/events',
        router: createEventCatalogRouter({
          baseUrl: 'http://catalog:4102', inventoryBaseUrl: 'http://inventory:4103', fetchImpl,
        }),
      }],
    });
    const response = await request(app).post('/api/events/event-id/add-seats')
      .set('Authorization', 'Bearer admin-token').set('X-Request-Id', 'request-1').send({ seats: 5 });
    expect(response.status).toBe(200);
    expect(response.body).toEqual(event);
    expect(fetchImpl).toHaveBeenCalledWith('http://inventory:4103/api/events/event-id/add-seats', expect.objectContaining({
      method: 'POST',
      headers: expect.objectContaining({ Authorization: 'Bearer admin-token', 'X-Request-Id': 'request-1' }),
      body: JSON.stringify({ seats: 5 }),
    }));
  });
});

describe('API Gateway booking route', () => {
  it('forwards auth, idempotency key, request id, and replays downstream response headers', async () => {
    const booking = { id: 'booking-1', status: 'confirmed', tickets: 2 };
    const fetchImpl = jest.fn().mockResolvedValue(new Response(JSON.stringify(booking), {
      status: 201,
      headers: { 'content-type': 'application/json', 'idempotent-replayed': 'true' },
    }));
    const app = createApp({
      config: { corsOrigins: [] },
      logger: pino({ level: 'silent' }),
      routers: [{
        path: '/api/events',
        router: createEventCatalogRouter({
          baseUrl: 'http://catalog:4102',
          bookingBaseUrl: 'http://booking:4104',
          fetchImpl,
        }),
      }],
    });

    const response = await request(app).post('/api/events/event-1/book')
      .set('Authorization', 'Bearer customer-token')
      .set('Idempotency-Key', 'booking-key-01')
      .set('X-Request-Id', 'request-1')
      .send({ tickets: 2 });

    expect(response.status).toBe(201);
    expect(response.body).toEqual(booking);
    expect(response.headers['idempotent-replayed']).toBe('true');
    expect(fetchImpl).toHaveBeenCalledWith('http://booking:4104/api/events/event-1/book', expect.objectContaining({
      method: 'POST',
      headers: expect.objectContaining({
        Authorization: 'Bearer customer-token',
        'Idempotency-Key': 'booking-key-01',
        'X-Request-Id': 'request-1',
      }),
      body: JSON.stringify({ tickets: 2 }),
    }));
  });
});
