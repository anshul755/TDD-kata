const request = require('supertest');
const { describe, expect, it } = require('@jest/globals');
const { createApp } = require('../../../app');
const { createCatalogCacheInvalidator } = require('../infrastructure/catalog-cache');

const eventId = '00000000-0000-4000-8000-000000000123';

function buildApp() {
  const calls = [];
  const redisSafe = {
    incr: jest.fn(async (key) => {
      calls.push('invalidate');
      return key === 'catalog:version'
        ? calls.filter((call) => call === 'invalidate').length
        : null;
    }),
  };
  const cacheInvalidator = createCatalogCacheInvalidator({
    redisSafe,
    logger: { warn: jest.fn() },
  });
  const app = createApp({
    config: { bookingServiceToken: 'service-token' },
    logger: { error: jest.fn() },
    tokenService: { verify: () => ({ sub: 'admin-1', role: 'admin' }) },
    cacheInvalidator,
    transaction: jest.fn(),
    repositories: { events: { findBookingQuote: jest.fn() } },
    useCases: {
      createEvent: {
        execute: jest.fn(async () => {
          calls.push('create-commit');
          return { id: eventId };
        }),
      },
      updateEvent: {
        execute: jest.fn(async () => {
          calls.push('update-commit');
          return { id: eventId };
        }),
      },
      deleteEvent: {
        execute: jest.fn(async () => {
          calls.push('delete-commit');
        }),
      },
      searchEvents: { execute: jest.fn(async () => ({ items: [], total: 0 })) },
    },
  });
  return { app, calls, redisSafe };
}

describe('admin mutation cache busting', () => {
  it('increments the catalog version after successful create, update, and delete commits', async () => {
    const { app, calls, redisSafe } = buildApp();
    const headers = { Authorization: 'Bearer admin-token' };
    const body = {
      eventCode: 'NEW-EVENT',
      name: 'New Event',
      venue: 'Hall',
      category: 'Music',
      startsAt: '2027-06-15T18:00:00.000Z',
      unitPriceMinor: 500,
      capacity: 10,
    };

    await request(app).post('/api/events').set(headers).send(body).expect(201);
    await request(app)
      .put(`/api/events/${eventId}`)
      .set(headers)
      .send({ name: 'Changed' })
      .expect(200);
    await request(app).delete(`/api/events/${eventId}`).set(headers).expect(204);

    expect(calls).toEqual([
      'create-commit',
      'invalidate',
      'update-commit',
      'invalidate',
      'delete-commit',
      'invalidate',
    ]);
    expect(redisSafe.incr).toHaveBeenCalledTimes(3);
    expect(redisSafe.incr).toHaveBeenCalledWith('catalog:version');
  });
});
