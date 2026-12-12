const { describe, expect, it } = require('@jest/globals');
const { SearchEventsUseCase } = require('../application/search-events.use-case');

class MutableClock {
  constructor(value) {
    this.set(value);
  }
  now() {
    return new Date(this.value.getTime());
  }
  set(value) {
    this.value = new Date(value);
  }
}

const eventOne = {
  id: 'event-1',
  eventCode: 'SUMMER1',
  name: 'Summer Sounds',
  description: '',
  venue: 'Hall',
  category: 'Music',
  startsAt: '2027-06-15T18:00:00.000Z',
  unitPriceMinor: 1250,
  currency: 'INR',
  status: 'active',
};
const eventTwo = {
  ...eventOne,
  id: 'event-2',
  eventCode: 'SUMMER2',
  name: 'Summer Night',
  startsAt: '2027-06-16T18:00:00.000Z',
};

function makeRedis() {
  const values = new Map();
  const redisSafe = {
    get: jest.fn(async (key) => values.get(key) ?? null),
    set: jest.fn(async (key, value) => {
      values.set(key, value);
      return 'OK';
    }),
    incr: jest.fn(async () => 1),
  };
  return { redisSafe, values };
}

function makeSearch({ items = [eventOne], redisSafe = makeRedis().redisSafe, clock } = {}) {
  const eventQueryRepository = {
    search: jest.fn(async (filters) => {
      const upcoming = items.filter(
        (event) => Date.parse(event.startsAt) > Date.parse(filters.now),
      );
      return { items: upcoming.slice(0, filters.pageSize), total: upcoming.length };
    }),
  };
  const inventoryRepository = {
    listAvailability: jest.fn(async (ids) =>
      ids.map((eventId) => ({
        eventId,
        capacity: 40,
        availableSeats: 17,
      })),
    ),
  };
  return {
    eventQueryRepository,
    inventoryRepository,
    useCase: new SearchEventsUseCase({
      eventQueryRepository,
      inventoryRepository,
      clock,
      redisSafe,
    }),
  };
}

describe('SearchEventsUseCase metadata cache', () => {
  it('queries and caches a miss, then serves the metadata hit without another query', async () => {
    const clock = new MutableClock('2027-01-01T00:00:00.000Z');
    const { redisSafe } = makeRedis();
    const { useCase, eventQueryRepository } = makeSearch({ clock, redisSafe });

    const first = await useCase.execute({ name: ' Summer ' });
    const second = await useCase.execute({ name: 'Summer' });

    expect(eventQueryRepository.search).toHaveBeenCalledTimes(1);
    expect(redisSafe.set).toHaveBeenCalledWith(
      expect.stringMatching(/^catalog:0:[a-f0-9]{40}$/),
      expect.any(String),
      45,
    );
    const cachedPage = JSON.parse(redisSafe.set.mock.calls[0][1]);
    expect(cachedPage.items[0]).not.toHaveProperty('availableSeats');
    expect(second.items[0]).toMatchObject(first.items[0]);
    expect(second.items[0]).not.toHaveProperty('eventId');
  });

  it('uses distinct cache keys for different filters, pages, and sort order', async () => {
    const clock = new MutableClock('2027-01-01T00:00:00.000Z');
    const { redisSafe } = makeRedis();
    const { useCase } = makeSearch({ clock, redisSafe });

    await useCase.execute({ name: 'Summer' });
    await useCase.execute({ name: 'Winter' });
    await useCase.execute({ name: 'Summer', page: '2' });
    await useCase.execute({ name: 'Summer', sortBy: 'price', order: 'desc' });

    const keys = redisSafe.set.mock.calls.map(([key]) => key);
    expect(new Set(keys).size).toBe(4);
    expect(keys.every((key) => /^catalog:0:[a-f0-9]{40}$/.test(key))).toBe(true);
  });

  it('fetches fresh availability for every response, including cache hits', async () => {
    const clock = new MutableClock('2027-01-01T00:00:00.000Z');
    const { redisSafe } = makeRedis();
    let availableSeats = 17;
    const { useCase, eventQueryRepository, inventoryRepository } = makeSearch({ clock, redisSafe });
    inventoryRepository.listAvailability.mockImplementation(async (ids) =>
      ids.map((eventId) => ({
        eventId,
        capacity: 40,
        availableSeats,
      })),
    );

    const first = await useCase.execute({});
    availableSeats = 9;
    const second = await useCase.execute({});

    expect(eventQueryRepository.search).toHaveBeenCalledTimes(1);
    expect(inventoryRepository.listAvailability).toHaveBeenCalledTimes(2);
    expect(first.items[0].availableSeats).toBe(17);
    expect(second.items[0].availableSeats).toBe(9);
  });

  it('refreshes the page from the database when a cached event has just started', async () => {
    const clock = new MutableClock('2027-06-15T17:59:00.000Z');
    const { redisSafe } = makeRedis();
    const { useCase, eventQueryRepository } = makeSearch({
      clock,
      redisSafe,
      items: [eventOne, eventTwo],
    });

    await useCase.execute({ pageSize: '1' });
    clock.set('2027-06-15T18:00:00.000Z');
    const result = await useCase.execute({ pageSize: '1' });

    expect(eventQueryRepository.search).toHaveBeenCalledTimes(2);
    expect(result.items.map((item) => item.id)).toEqual(['event-2']);
  });

  it('bypasses Redis when it is unavailable and still returns current database results', async () => {
    const clock = new MutableClock('2027-01-01T00:00:00.000Z');
    const redisSafe = {
      get: jest.fn(async () => null),
      set: jest.fn(async () => null),
    };
    const { useCase, eventQueryRepository } = makeSearch({ clock, redisSafe });

    const first = await useCase.execute({});
    const second = await useCase.execute({});

    expect(eventQueryRepository.search).toHaveBeenCalledTimes(2);
    expect(first.items[0].id).toBe('event-1');
    expect(second.items[0].availableSeats).toBe(17);
  });

  it('returns updated name and price after the catalog version is incremented', async () => {
    const clock = new MutableClock('2027-01-01T00:00:00.000Z');
    const { redisSafe, values } = makeRedis();
    let version = 0;
    redisSafe.get.mockImplementation(async (key) =>
      key === 'catalog:version' ? String(version) : (values.get(key) ?? null),
    );
    redisSafe.incr.mockImplementation(async () => {
      version += 1;
      return version;
    });
    const rows = [eventOne];
    const { useCase, eventQueryRepository } = makeSearch({ clock, redisSafe, items: rows });

    const before = await useCase.execute({});
    rows[0] = { ...eventOne, name: 'New Summer Sounds', unitPriceMinor: 2000 };
    await redisSafe.incr('catalog:version');
    const after = await useCase.execute({});

    expect(before.items[0].name).toBe('Summer Sounds');
    expect(after.items[0]).toMatchObject({ name: 'New Summer Sounds', unitPriceMinor: 2000 });
    expect(eventQueryRepository.search).toHaveBeenCalledTimes(2);
  });
});
