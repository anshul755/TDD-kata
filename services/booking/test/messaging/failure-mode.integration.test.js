const { afterAll, beforeEach, describe, expect, it } = require('@jest/globals');
const {
  createAuditLogConsumer,
} = require('../../src/modules/messaging/consumers/audit-log.consumer');
const { publishBatch } = require('../../src/modules/messaging/infrastructure/outbox-relay');
const { TOPICS } = require('../../src/modules/messaging/topics');
const { closePool, getPool, resetDb } = require('../helpers/db');

const eventId = 'e0000000-0000-4000-8000-000000000201';
const bookingId = 'b0000000-0000-4000-8000-000000000201';
const eventEntityId = 'a0000000-0000-4000-8000-000000000201';

beforeEach(resetDb);
afterAll(closePool);

function fakeConsumerKafka() {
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
  return {
    kafka: { consumer: jest.fn(() => consumer) },
    consumer,
    deliver: async (message) => eachMessage(message),
  };
}

async function insertBookingEvent(id = eventId, timestamp = '2035-01-01T00:00:00.000Z') {
  await getPool().query(
    `INSERT INTO outbox_events
       (id, aggregate_type, aggregate_id, event_type, version, payload, correlation_id, created_at)
     VALUES ($1, 'booking', $2, 'BookingConfirmed', 1, $3::jsonb, 'request-order-1', $4)`,
    [
      id,
      bookingId,
      JSON.stringify({
        eventId: eventEntityId,
        bookingId,
        userId: 'c0000000-0000-4000-8000-000000000201',
        tickets: 1,
      }),
      timestamp,
    ],
  );
}

describe('Booking messaging failure modes', () => {
  it('re-publishes after a simulated crash and records one audit row for the duplicate', async () => {
    await insertBookingEvent();
    const realPool = getPool();
    let failMark = true;
    const failingMarkPool = {
      connect: async () => {
        const client = await realPool.connect();
        return {
          query: async (sql, params) => {
            if (failMark && String(sql).includes('UPDATE outbox_events SET published_at')) {
              failMark = false;
              throw new Error('simulated relay crash before database mark');
            }
            return client.query(sql, params);
          },
          release: () => client.release(),
        };
      },
    };
    const published = [];
    const producer = {
      send: jest.fn(async ({ topic, messages }) => {
        published.push({ topic, ...messages[0] });
      }),
    };

    await expect(publishBatch({ pool: failingMarkPool, producer })).rejects.toThrow(
      'simulated relay crash',
    );
    expect(
      (await realPool.query('SELECT published_at FROM outbox_events')).rows[0].published_at,
    ).toBeNull();
    expect(await publishBatch({ pool: realPool, producer })).toBe(1);
    expect(published).toHaveLength(2);
    expect(published[0].topic).toBe(TOPICS.BOOKING);
    expect(published[0].value).toBe(published[1].value);

    const fakeKafka = fakeConsumerKafka();
    const consumerProducer = { send: jest.fn(), connect: jest.fn(), disconnect: jest.fn() };
    const auditConsumer = createAuditLogConsumer({
      kafka: fakeKafka.kafka,
      pool: realPool,
      producer: consumerProducer,
    });
    await auditConsumer.start();
    for (const [offset, record] of published.entries()) {
      await fakeKafka.deliver({
        topic: record.topic,
        partition: 0,
        message: {
          offset: String(offset),
          key: record.key,
          value: Buffer.from(record.value),
          headers: record.headers,
        },
      });
    }
    await auditConsumer.stop();

    expect(
      (
        await realPool.query('SELECT count(*)::int AS count FROM audit_log WHERE event_id=$1', [
          eventId,
        ])
      ).rows[0].count,
    ).toBe(1);
    expect(
      (
        await realPool.query(
          'SELECT count(*)::int AS count FROM processed_events WHERE event_id=$1',
          [eventId],
        )
      ).rows[0].count,
    ).toBe(1);
  });

  it('publishes same-event bookings in outbox order with the same Kafka key', async () => {
    const firstId = 'e0000000-0000-4000-8000-000000000202';
    const secondId = 'e0000000-0000-4000-8000-000000000203';
    await insertBookingEvent(secondId, '2035-01-01T00:00:01.000Z');
    await insertBookingEvent(firstId, '2035-01-01T00:00:00.000Z');
    const producer = { send: jest.fn(async () => undefined) };

    expect(await publishBatch({ pool: getPool(), producer })).toBe(2);
    const records = producer.send.mock.calls.map(([call]) => call.messages[0]);
    expect(records.map((record) => JSON.parse(record.value).eventId)).toEqual([firstId, secondId]);
    expect(records.map((record) => record.key)).toEqual([eventEntityId, eventEntityId]);
  });
});
