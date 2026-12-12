const { describe, expect, it } = require('@jest/globals');
const { publishBatch, createRelayLoop } = require('../src/modules/messaging/infrastructure/outbox-relay');
const { TOPICS, topicForEventType, messageKeyForEvent } = require('../src/modules/messaging/topics');
const { createKafka, createProducer } = require('../src/platform/kafka');

function validRow(overrides = {}) {
  return {
    id: 'e0000000-0000-4000-8000-000000000001',
    aggregate_type: 'booking',
    aggregate_id: 'booking-1',
    event_type: 'BookingConfirmed',
    version: 1,
    payload: { eventId: 'event-1', bookingId: 'booking-1', tickets: 2 },
    correlation_id: 'req-1',
    created_at: new Date('2035-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

function fakePool(rows) {
  const queries = [];
  const client = {
    query: jest.fn(async (sql, params = []) => {
      queries.push({ sql: String(sql), params });
      if (String(sql).includes('SELECT id, aggregate_type')) return { rows };
      if (String(sql).includes('UPDATE outbox_events')) return { rowCount: 1 };
      return { rows: [] };
    }),
    release: jest.fn(),
  };
  return { pool: { connect: jest.fn(async () => client) }, client, queries };
}

describe('Kafka topics and producer setup', () => {
  it('routes event types to owner topics, including their DLQs', () => {
    expect(topicForEventType('UserRegistered')).toBe(TOPICS.USER);
    expect(topicForEventType('UserRoleChanged')).toBe(TOPICS.USER);
    expect(topicForEventType('EventCreated')).toBe(TOPICS.EVENT);
    expect(topicForEventType('SeatsAdded')).toBe(TOPICS.EVENT);
    expect(topicForEventType('BookingConfirmed')).toBe(TOPICS.BOOKING);
    expect(topicForEventType('BookingCancelled')).toBe(TOPICS.BOOKING);
    expect(Object.values(TOPICS)).toEqual(expect.arrayContaining([
      'user.dlq.v1', 'event.dlq.v1', 'booking.dlq.v1',
    ]));
  });

  it('uses userId keys for user events and eventId keys for event and booking events', () => {
    expect(messageKeyForEvent('UserRegistered', { userId: 'user-1' }, 'fallback')).toBe('user-1');
    expect(messageKeyForEvent('EventCreated', { eventId: 'event-1' }, 'fallback')).toBe('event-1');
    expect(messageKeyForEvent('BookingConfirmed', { eventId: 'event-1' }, 'booking-1')).toBe('event-1');
  });

  it('builds Kafka clients from configured brokers and creates an idempotent producer', () => {
    const calls = [];
    class FakeKafka {
      constructor(options) { calls.push(options); }
      producer(options) { calls.push(options); return { options }; }
    }
    const kafka = createKafka({ kafkaBrokers: 'broker-a:9092, broker-b:9092' }, FakeKafka);
    const producer = createProducer(kafka);
    expect(calls[0]).toMatchObject({ clientId: 'event-ticket', brokers: ['broker-a:9092', 'broker-b:9092'], retry: expect.any(Object) });
    expect(producer.options).toEqual({ idempotent: true, maxInFlightRequests: 1 });
  });
});

describe('Booking outbox relay', () => {
  it('publishes unpublished rows in order and marks each published in the transaction', async () => {
    const rows = [validRow(), validRow({ id: 'e0000000-0000-4000-8000-000000000002', event_type: 'BookingCancelled' })];
    const { pool, client, queries } = fakePool(rows);
    const producer = { send: jest.fn(async () => undefined) };

    const count = await publishBatch({ pool, producer, batchSize: 10 });

    expect(count).toBe(2);
    expect(producer.send.mock.calls.map(([message]) => message.messages[0].key)).toEqual(['event-1', 'event-1']);
    expect(JSON.parse(producer.send.mock.calls[0][0].messages[0].value)).toMatchObject({ eventType: 'BookingConfirmed' });
    expect(producer.send.mock.calls[0][0].messages[0].headers).toMatchObject({ eventType: 'BookingConfirmed', correlationId: 'req-1' });
    expect(queries[1].sql).toMatch(/ORDER BY created_at, id LIMIT \$1 FOR UPDATE SKIP LOCKED/);
    expect(queries.filter(({ sql }) => sql.includes('UPDATE outbox_events'))).toHaveLength(2);
    expect(client.query).toHaveBeenCalledWith('COMMIT');
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  it('rolls back and leaves rows unpublished when Kafka send fails', async () => {
    const { pool, client, queries } = fakePool([validRow()]);
    const producer = { send: jest.fn(async () => { throw new Error('broker offline'); }) };

    await expect(publishBatch({ pool, producer })).rejects.toThrow('broker offline');

    expect(queries.some(({ sql }) => sql.includes('UPDATE outbox_events'))).toBe(false);
    expect(client.query).toHaveBeenCalledWith('ROLLBACK');
  });

  it('quarantines an invalid envelope and continues publishing later rows', async () => {
    const rows = [validRow({ id: 'bad-id' }), validRow({ id: 'e0000000-0000-4000-8000-000000000002' })];
    const { pool, queries } = fakePool(rows);
    const producer = { send: jest.fn(async () => undefined) };
    const logger = { warn: jest.fn() };

    expect(await publishBatch({ pool, producer, logger })).toBe(1);

    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(queries.some(({ sql }) => sql.includes('failed_at'))).toBe(true);
    expect(producer.send).toHaveBeenCalledTimes(1);
  });
});

describe('relay loop lifecycle', () => {
  it('stop waits for the current batch before resolving', async () => {
    let finishBatch;
    const publish = jest.fn(() => new Promise((resolve) => { finishBatch = resolve; }));
    const loop = createRelayLoop({ publishBatch: publish, intervalMs: 1000, logger: { error: jest.fn() } });

    loop.start();
    await new Promise((resolve) => setImmediate(resolve));
    let stopped = false;
    const stop = loop.stop().then(() => { stopped = true; });
    await Promise.resolve();
    expect(stopped).toBe(false);
    finishBatch();
    await stop;
    expect(stopped).toBe(true);
  });

  it('logs publish errors and continues with backoff rather than rejecting the loop', async () => {
    const logger = { error: jest.fn() };
    const loop = createRelayLoop({ publishBatch: jest.fn().mockRejectedValue(new Error('db down')), intervalMs: 1, logger, random: () => 0.5 });
    loop.start();
    await new Promise((resolve) => setTimeout(resolve, 10));
    await loop.stop();
    expect(logger.error).toHaveBeenCalled();
  });
});
