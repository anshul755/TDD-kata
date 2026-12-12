const { describe, expect, it } = require('@jest/globals');
const {
  createConsumerRunner,
} = require('../../src/modules/messaging/infrastructure/consumer-runner');

const event = {
  eventId: 'e0000000-0000-4000-8000-000000000001',
  eventType: 'BookingConfirmed',
  version: 1,
  occurredAt: '2035-01-01T00:00:00.000Z',
  aggregateId: 'booking-1',
  correlationId: 'request-1',
  payload: { eventId: 'event-1', bookingId: 'booking-1' },
};

function createHarness() {
  const processed = new Set();
  let staged = null;
  const client = {
    query: jest.fn(async (sql, params = []) => {
      if (sql === 'BEGIN') staged = null;
      if (sql.includes('INSERT INTO processed_events')) {
        const key = `${params[0]}:${params[1]}`;
        if (processed.has(key)) return { rows: [] };
        staged = key;
        return { rows: [{ event_id: params[1] }] };
      }
      if (sql === 'COMMIT' && staged) processed.add(staged);
      if (sql === 'ROLLBACK') staged = null;
      return { rows: [] };
    }),
    release: jest.fn(),
  };
  const pool = { connect: jest.fn(async () => client) };
  const consumer = {
    connect: jest.fn(),
    subscribe: jest.fn(),
    run: jest.fn(async ({ eachMessage }) => {
      consumer.eachMessage = eachMessage;
    }),
    stop: jest.fn(),
    disconnect: jest.fn(),
    commitOffsets: jest.fn(),
  };
  const kafka = { consumer: jest.fn(() => consumer) };
  const producer = { send: jest.fn() };
  return { processed, client, pool, consumer, kafka, producer };
}

function kafkaMessage(envelope = event, overrides = {}) {
  return {
    topic: 'booking.events.v1',
    partition: 0,
    message: {
      offset: '4',
      key: Buffer.from('event-1'),
      value: Buffer.from(JSON.stringify(envelope)),
      headers: {},
      ...overrides,
    },
  };
}

describe('Kafka consumer runner', () => {
  it('calls the handler once per eventId and commits duplicate delivery without handling twice', async () => {
    const h = createHarness();
    const handler = jest.fn();
    const runner = createConsumerRunner({
      ...h,
      name: 'audit-log',
      groupId: 'audit',
      topics: ['booking.events.v1'],
      handler,
    });
    await runner.start();
    await h.consumer.eachMessage(kafkaMessage());
    await h.consumer.eachMessage(kafkaMessage());

    expect(handler).toHaveBeenCalledTimes(1);
    expect(h.consumer.commitOffsets).toHaveBeenCalledTimes(2);
    expect(h.processed.size).toBe(1);
    await runner.stop();
  });

  it('rolls back the processed-event insert when the handler fails', async () => {
    const h = createHarness();
    const runner = createConsumerRunner({
      ...h,
      name: 'failing',
      groupId: 'failing',
      topics: ['booking.events.v1'],
      handler: jest.fn(async () => {
        throw new Error('temporary failure');
      }),
      maxAttempts: 1,
      sleep: jest.fn(),
    });
    await runner.start();
    await h.consumer.eachMessage(kafkaMessage());

    expect(h.processed.size).toBe(0);
    expect(h.client.query).toHaveBeenCalledWith('ROLLBACK');
    await runner.stop();
  });

  it('retries, sends the original payload and error headers to DLQ, then continues with the next record', async () => {
    const h = createHarness();
    const sleep = jest.fn();
    const handler = jest
      .fn()
      .mockRejectedValueOnce(new Error('handler unavailable'))
      .mockRejectedValueOnce(new Error('handler unavailable'))
      .mockResolvedValueOnce(undefined);
    const runner = createConsumerRunner({
      ...h,
      name: 'audit-log',
      groupId: 'audit',
      topics: ['booking.events.v1'],
      handler,
      maxAttempts: 2,
      baseDelayMs: 1,
      sleep,
      random: () => 0,
      clock: { now: () => new Date('2035-01-01T00:00:00.000Z') },
    });
    await runner.start();
    const original = Buffer.from(JSON.stringify(event));
    await h.consumer.eachMessage(kafkaMessage(event, { value: original }));
    await h.consumer.eachMessage(
      kafkaMessage({ ...event, eventId: 'e0000000-0000-4000-8000-000000000002' }, { offset: '5' }),
    );

    expect(sleep).toHaveBeenCalledTimes(1);
    expect(h.producer.send).toHaveBeenCalledWith(
      expect.objectContaining({
        topic: 'booking.dlq.v1',
        messages: [
          expect.objectContaining({
            value: original,
            headers: expect.objectContaining({
              error: expect.any(Buffer),
              attempts: expect.any(Buffer),
              consumerName: expect.any(Buffer),
            }),
          }),
        ],
      }),
    );
    expect(h.consumer.commitOffsets).toHaveBeenCalledTimes(2);
    expect(handler).toHaveBeenCalledTimes(3);
    await runner.stop();
  });

  it('sends invalid envelopes straight to DLQ without invoking the handler', async () => {
    const h = createHarness();
    const handler = jest.fn();
    const runner = createConsumerRunner({
      ...h,
      name: 'audit-log',
      groupId: 'audit',
      topics: ['booking.events.v1'],
      handler,
    });
    await runner.start();
    const raw = Buffer.from('{"not":"an envelope"}');
    await h.consumer.eachMessage(kafkaMessage(event, { value: raw }));

    expect(handler).not.toHaveBeenCalled();
    expect(h.producer.send).toHaveBeenCalledWith(
      expect.objectContaining({
        topic: 'booking.dlq.v1',
        messages: [expect.objectContaining({ value: raw })],
      }),
    );
    expect(h.consumer.commitOffsets).toHaveBeenCalledTimes(1);
    await runner.stop();
  });
});
