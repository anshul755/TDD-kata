const { describe, expect, it } = require('@jest/globals');
const { TOPICS } = require('../../src/modules/messaging/topics');
const {
  createAuditLogConsumer,
  createAuditLogHandler,
} = require('../../src/modules/messaging/consumers/audit-log.consumer');

describe('audit log consumer handler', () => {
  it('writes an envelope once using the consumer transaction client', async () => {
    const client = { query: jest.fn(async () => ({ rowCount: 1 })) };
    const handler = createAuditLogHandler();
    const envelope = {
      eventId: 'e0000000-0000-4000-8000-000000000001',
      eventType: 'BookingConfirmed',
      version: 1,
      occurredAt: '2035-01-01T00:00:00.000Z',
      aggregateId: 'booking-1',
      correlationId: 'request-1',
      payload: { eventId: 'event-1' },
    };

    await handler(envelope, { client });

    expect(client.query).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO audit_log'), [
      envelope.eventId,
      envelope.eventType,
      envelope.aggregateId,
      JSON.stringify(envelope.payload),
      envelope.occurredAt,
    ]);
    expect(client.query.mock.calls[0][0]).toMatch(/ON CONFLICT \(event_id\) DO NOTHING/);
  });
});

describe('audit log consumer subscriptions', () => {
  it('subscribes to user, event, and booking topics', async () => {
    const consumer = {
      connect: jest.fn(),
      subscribe: jest.fn(),
      run: jest.fn(),
      stop: jest.fn(),
      disconnect: jest.fn(),
      commitOffsets: jest.fn(),
    };
    const producer = { connect: jest.fn(), disconnect: jest.fn(), send: jest.fn() };
    const audit = createAuditLogConsumer({
      kafka: { consumer: jest.fn(() => consumer) },
      pool: { connect: jest.fn() },
      producer,
    });

    await audit.start();

    expect(consumer.subscribe.mock.calls.map(([options]) => options.topic)).toEqual([
      TOPICS.USER,
      TOPICS.EVENT,
      TOPICS.BOOKING,
    ]);
    await audit.stop();
  });
});
