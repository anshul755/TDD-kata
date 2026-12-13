const { main } = require('../../../../scripts/seed-demo-events');
const { DEMO_EVENTS } = require('../../../../scripts/demo-events');
const { loadConfig } = require('../../../platform/config');
const { createPool } = require('../../../platform/db');
const { createRedis } = require('../../../platform/redis');
const { buildContainer } = require('../../../container');

jest.mock('../../../platform/config');
jest.mock('../../../platform/db');
jest.mock('../../../platform/redis');
jest.mock('../../../container');
jest.mock('../../../platform/logger', () => ({
  createLogger: () => ({ info: jest.fn(), warn: jest.fn() }),
}));

const local = {
  databaseUrl: 'postgres://localhost/catalog',
  inventoryServiceUrl: 'http://localhost:4103',
  redisUrl: 'redis://localhost:6379',
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.replaceProperty(process, 'env', {
    ...process.env,
    NODE_ENV: 'development',
    DEMO_SEED_CONFIRM: 'LOAD_DEMO_DATA',
  });
  loadConfig.mockReturnValue(local);
});

afterEach(() => jest.restoreAllMocks());

it.each([
  { inventoryServiceUrl: 'https://inventory.example.org' },
  { redisUrl: 'redis://cache.example.org' },
  { databaseUrl: 'postgres://localhost/catalog?host=remote.example.org' },
])('rejects nonlocal seed targets before connecting (%j)', async (target) => {
  loadConfig.mockReturnValue({ ...local, ...target });
  createPool.mockImplementation(() => {
    throw new Error('Unexpected database connection');
  });
  await expect(main()).rejects.toThrow(/local/i);
  expect(createPool).not.toHaveBeenCalled();
});

it('skips existing codes before initializing seats and connects before refreshing the cache', async () => {
  const existing = DEMO_EVENTS.slice(1).map((event) => ({ event_code: event.eventCode }));
  const pool = { query: jest.fn().mockResolvedValue({ rows: existing }), end: jest.fn() };
  const connect = jest.fn().mockResolvedValue(undefined);
  const invalidate = jest.fn();
  const execute = jest.fn();
  createPool.mockReturnValue(pool);
  createRedis.mockReturnValue({ client: { connect }, close: jest.fn() });
  buildContainer.mockReturnValue({
    clock: { now: () => new Date('2026-12-13T00:00:00Z') },
    useCases: { createEvent: { execute } },
    cacheInvalidator: { invalidate },
  });

  const result = await main();
  expect(execute).toHaveBeenCalledTimes(1);
  expect(result.created).toEqual([DEMO_EVENTS[0].eventCode]);
  expect(result.skipped).toHaveLength(existing.length);
  expect(connect.mock.invocationCallOrder[0]).toBeLessThan(invalidate.mock.invocationCallOrder[0]);
  expect(pool.end).toHaveBeenCalled();
});

it('keeps the seed successful when the optional cache cannot connect', async () => {
  const close = jest.fn();
  const invalidate = jest.fn();
  const connect = jest.fn().mockRejectedValue(new Error('Cache offline'));
  createPool.mockReturnValue({ query: async () => ({ rows: [] }), end: jest.fn() });
  createRedis.mockReturnValue({ client: { connect }, close });
  buildContainer.mockReturnValue({
    clock: { now: () => new Date('2026-12-13T00:00:00Z') },
    useCases: { createEvent: { execute: jest.fn() } },
    cacheInvalidator: { invalidate },
  });

  const result = await main();
  expect(result.created).toHaveLength(DEMO_EVENTS.length);
  expect(invalidate).not.toHaveBeenCalled();
  expect(close).toHaveBeenCalled();
});
