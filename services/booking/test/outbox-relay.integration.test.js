const { Kafka } = require('kafkajs');
const { afterAll, beforeEach, describe, expect, it } = require('@jest/globals');
const { publishBatch } = require('../src/modules/messaging/infrastructure/outbox-relay');
const { TOPICS } = require('../src/modules/messaging/topics');
const { closePool, getPool, resetDb } = require('./helpers/db');

beforeEach(resetDb);
afterAll(closePool);

describe('Booking outbox relay PostgreSQL concurrency', () => {
  it('uses SKIP LOCKED so concurrent relays publish each outbox row once', async () => {
    const pool = getPool();
    for (let index = 0; index < 8; index += 1) {
      await pool.query(
        `
        INSERT INTO outbox_events (id, aggregate_type, aggregate_id, event_type, version, payload)
        VALUES (gen_random_uuid(), 'booking', $1, 'BookingConfirmed', 1, $2::jsonb)
      `,
        [
          `booking-${index}`,
          JSON.stringify({ eventId: `event-${index}`, bookingId: `booking-${index}` }),
        ],
      );
    }
    const published = [];
    const producer = { send: jest.fn(async ({ messages }) => published.push(messages[0].key)) };
    const [first, second] = await Promise.all([
      publishBatch({ pool, producer, batchSize: 8 }),
      publishBatch({ pool, producer, batchSize: 8 }),
    ]);

    expect(first + second).toBe(8);
    expect(published).toHaveLength(8);
    expect(new Set(published).size).toBe(8);
    expect(
      (
        await pool.query(
          'SELECT count(*)::int AS count FROM outbox_events WHERE published_at IS NOT NULL',
        )
      ).rows[0].count,
    ).toBe(8);
  });
});

const kafkaAvailable = Boolean(process.env.KAFKA_BROKERS);
const kafkaTest = kafkaAvailable ? it : it.skip;

describe('Booking outbox relay Kafka integration', () => {
  kafkaTest(
    kafkaAvailable
      ? 'publishes an envelope that a Kafka consumer can read'
      : 'skips Kafka integration because KAFKA_BROKERS is unset',
    async () => {
      const pool = getPool();
      await pool.query(`
      INSERT INTO outbox_events (id, aggregate_type, aggregate_id, event_type, version, payload, correlation_id)
      VALUES ('e0000000-0000-4000-8000-000000000099', 'booking', 'booking-99',
              'BookingConfirmed', 1, '{"eventId":"event-99","bookingId":"booking-99"}', 'req-kafka')
    `);
      const brokers = process.env.KAFKA_BROKERS.split(',').map((broker) => broker.trim());
      const kafka = new Kafka({ clientId: 'event-ticket-test', brokers, retry: { retries: 1 } });
      const producer = kafka.producer({ idempotent: true, maxInFlightRequests: 1 });
      const consumer = kafka.consumer({ groupId: `booking-relay-test-${Date.now()}` });
      let timeout;
      let resolveMessage;
      const received = new Promise((resolve, reject) => {
        resolveMessage = resolve;
        timeout = setTimeout(
          () => reject(new Error('Timed out waiting for Kafka test record.')),
          15000,
        );
      });
      try {
        await producer.connect();
        await consumer.connect();
        await consumer.subscribe({ topic: TOPICS.BOOKING, fromBeginning: false });
        await consumer.run({
          eachMessage: async ({ message }) => {
            clearTimeout(timeout);
            resolveMessage(JSON.parse(message.value.toString()));
          },
        });
        await publishBatch({ pool, producer, batchSize: 1 });
        expect(await received).toMatchObject({
          eventId: 'e0000000-0000-4000-8000-000000000099',
          eventType: 'BookingConfirmed',
        });
      } finally {
        clearTimeout(timeout);
        await consumer.disconnect().catch(() => undefined);
        await producer.disconnect().catch(() => undefined);
      }
    },
  );

  kafkaTest(
    kafkaAvailable
      ? 'keeps same-event booking records in outbox order on one Kafka partition'
      : 'skips partition ordering because KAFKA_BROKERS is unset',
    async () => {
      const pool = getPool();
      const eventKey = 'event-ordering-201';
      await pool.query(
        `INSERT INTO outbox_events (id, aggregate_type, aggregate_id, event_type, version, payload, created_at)
         VALUES
           ('e0000000-0000-4000-8000-000000000202', 'booking', 'booking-later', 'BookingConfirmed', 1, $1::jsonb, '2035-01-01T00:00:01Z'),
           ('e0000000-0000-4000-8000-000000000201', 'booking', 'booking-first', 'BookingConfirmed', 1, $2::jsonb, '2035-01-01T00:00:00Z')`,
        [
          JSON.stringify({ eventId: eventKey, bookingId: 'booking-later' }),
          JSON.stringify({ eventId: eventKey, bookingId: 'booking-first' }),
        ],
      );
      const brokers = process.env.KAFKA_BROKERS.split(',').map((broker) => broker.trim());
      const kafka = new Kafka({ clientId: 'event-ticket-order-test', brokers });
      const producer = kafka.producer({ idempotent: true, maxInFlightRequests: 1 });
      const sendMetadata = [];
      const observedProducer = {
        send: async (message) => {
          const result = await producer.send(message);
          sendMetadata.push(result[0]);
          return result;
        },
      };
      try {
        await producer.connect();
        expect(await publishBatch({ pool, producer: observedProducer, batchSize: 2 })).toBe(2);
        expect(sendMetadata).toHaveLength(2);
        expect(sendMetadata[0].partition).toBe(sendMetadata[1].partition);
        const outboxOrder = await pool.query(
          'SELECT id FROM outbox_events ORDER BY created_at, id',
        );
        expect(outboxOrder.rows.map(({ id }) => id)).toEqual([
          'e0000000-0000-4000-8000-000000000201',
          'e0000000-0000-4000-8000-000000000202',
        ]);
      } finally {
        await producer.disconnect().catch(() => undefined);
      }
    },
  );
});
