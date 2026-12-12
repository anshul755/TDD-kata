const { describe, expect, it } = require('@jest/globals');
const { createCacheInvalidationConsumer } = require('../consumers/cache-invalidation.consumer');

describe('Event Catalog cache invalidation consumer', () => {
  it('subscribes to event events and increments version only for catalog mutations', async () => {
    let runnerOptions;
    const runnerFactory = jest.fn((options) => {
      runnerOptions = options;
      return { start: jest.fn(), stop: jest.fn() };
    });
    const redisSafe = { incr: jest.fn(async () => 1) };

    createCacheInvalidationConsumer({
      kafka: {},
      pool: {},
      producer: {},
      redisSafe,
      runnerFactory,
    });

    expect(runnerOptions.topics).toEqual(['event.events.v1']);
    expect(runnerOptions.name).toBe('event-catalog-cache-invalidation');
    await runnerOptions.handler({ eventType: 'EventCreated' });
    await runnerOptions.handler({ eventType: 'EventUpdated' });
    await runnerOptions.handler({ eventType: 'EventDeleted' });
    await runnerOptions.handler({ eventType: 'SeatsAdded' });
    await runnerOptions.handler({ eventType: 'BookingConfirmed' });

    expect(redisSafe.incr).toHaveBeenCalledTimes(3);
    expect(redisSafe.incr).toHaveBeenCalledWith('catalog:version');
  });

  it('increments the version once when the same event is delivered more than once', async () => {
    const processed = new Set();
    let eachMessage;
    const consumer = {
      connect: jest.fn(),
      subscribe: jest.fn(),
      run: jest.fn(async (options) => {
        eachMessage = options.eachMessage;
      }),
      commitOffsets: jest.fn(),
      stop: jest.fn(),
      disconnect: jest.fn(),
    };
    const client = {
      async query(sql, values) {
        if (sql.startsWith('INSERT INTO processed_events')) {
          if (processed.has(values[1])) return { rows: [] };
          processed.add(values[1]);
          return { rows: [{ event_id: values[1] }] };
        }
        return { rows: [] };
      },
      release: jest.fn(),
    };
    const redisSafe = { incr: jest.fn(async () => 1) };
    const runner = createCacheInvalidationConsumer({
      kafka: { consumer: jest.fn(() => consumer) },
      pool: { connect: jest.fn(async () => client) },
      producer: { send: jest.fn() },
      redisSafe,
      logger: { warn: jest.fn() },
      manageProducerLifecycle: false,
    });
    const event = {
      eventId: '00000000-0000-4000-8000-000000000123',
      eventType: 'EventUpdated',
      version: 1,
      occurredAt: '2027-01-01T00:00:00.000Z',
      aggregateId: '00000000-0000-4000-8000-000000000124',
      correlationId: null,
      payload: { name: 'Updated event' },
    };

    await runner.start();
    for (const offset of ['0', '1']) {
      await eachMessage({
        topic: 'event.events.v1',
        partition: 0,
        message: {
          offset,
          value: Buffer.from(JSON.stringify(event)),
          key: Buffer.from(event.aggregateId),
        },
      });
    }

    expect(redisSafe.incr).toHaveBeenCalledTimes(1);
    expect(consumer.commitOffsets).toHaveBeenCalledTimes(2);
    await runner.stop();
  });
});
