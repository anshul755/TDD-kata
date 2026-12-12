const { Kafka } = require('kafkajs');
const { afterAll, beforeEach, describe, expect, it } = require('@jest/globals');
const {
  createAuditLogConsumer,
} = require('../../src/modules/messaging/consumers/audit-log.consumer');
const {
  createConsumerRunner,
} = require('../../src/modules/messaging/infrastructure/consumer-runner');
const { TOPICS } = require('../../src/modules/messaging/topics');
const { closePool, getPool, resetDb } = require('../helpers/db');

const brokers = String(process.env.KAFKA_BROKERS || '')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);
const kafkaTest = brokers.length ? it : it.skip;
const kafka = brokers.length
  ? new Kafka({ clientId: 'booking-consumer-integration-test', brokers })
  : null;

beforeEach(async () => {
  if (brokers.length) await resetDb();
});
afterAll(closePool);

function envelope(eventId) {
  return {
    eventId,
    eventType: 'BookingConfirmed',
    version: 1,
    occurredAt: new Date().toISOString(),
    aggregateId: 'booking-integration',
    correlationId: 'consumer-integration',
    payload: { eventId: 'event-integration', bookingId: 'booking-integration' },
  };
}

async function waitFor(test, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await test()) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('Timed out waiting for consumer integration result.');
}

describe('Kafka consumer integration', () => {
  kafkaTest('processes a happy path event and safely deduplicates redelivery', async () => {
    const pool = getPool();
    const groupId = `audit-integration-${Date.now()}`;
    const logger = { debug: jest.fn() };
    const runner = createAuditLogConsumer({
      kafka,
      pool,
      producer: kafka.producer(),
      groupId,
      logger,
    });
    const producer = kafka.producer();
    const message = envelope('e0000000-0000-4000-8000-000000000101');
    try {
      await runner.start();
      await producer.connect();
      await producer.send({
        topic: TOPICS.BOOKING,
        messages: [{ key: 'event-integration', value: JSON.stringify(message) }],
      });
      await waitFor(
        async () =>
          (await pool.query('SELECT 1 FROM audit_log WHERE event_id=$1', [message.eventId]))
            .rowCount === 1,
      );
      await producer.send({
        topic: TOPICS.BOOKING,
        messages: [{ key: 'event-integration', value: JSON.stringify(message) }],
      });
      await waitFor(async () => logger.debug.mock.calls.length === 1);
      expect(
        (
          await pool.query('SELECT count(*)::int AS count FROM audit_log WHERE event_id=$1', [
            message.eventId,
          ])
        ).rows[0].count,
      ).toBe(1);
      expect(
        (
          await pool.query(
            'SELECT count(*)::int AS count FROM processed_events WHERE consumer_name=$1 AND event_id=$2',
            ['audit-log', message.eventId],
          )
        ).rows[0].count,
      ).toBe(1);
    } finally {
      await runner.stop();
      await producer.disconnect();
    }
  });

  kafkaTest(
    'sends a failed record to its DLQ and preserves the original payload and error headers',
    async () => {
      const mainConsumer = createConsumerRunner({
        kafka,
        pool: getPool(),
        producer: kafka.producer(),
        name: 'integration-failing-handler',
        groupId: `failing-integration-${Date.now()}`,
        topics: [TOPICS.BOOKING],
        handler: async () => {
          throw new Error('intentional integration failure');
        },
        maxAttempts: 1,
        sleep: async () => undefined,
      });
      const dlqConsumer = kafka.consumer({ groupId: `dlq-integration-${Date.now()}` });
      const producer = kafka.producer();
      const raw = Buffer.from(JSON.stringify(envelope('e0000000-0000-4000-8000-000000000102')));
      let resolveDlq;
      const received = new Promise((resolve) => {
        resolveDlq = resolve;
      });
      let timeoutId;
      try {
        await dlqConsumer.connect();
        await dlqConsumer.subscribe({ topic: TOPICS.BOOKING_DLQ, fromBeginning: false });
        await dlqConsumer.run({ eachMessage: async ({ message }) => resolveDlq(message) });
        await mainConsumer.start();
        await producer.connect();
        await producer.send({
          topic: TOPICS.BOOKING,
          messages: [{ key: 'event-integration', value: raw }],
        });
        const deadLetter = await Promise.race([
          received,
          new Promise((_, reject) => {
            timeoutId = setTimeout(
              () => reject(new Error('Timed out waiting for DLQ record.')),
              10000,
            );
          }),
        ]);
        expect(deadLetter.value).toEqual(raw);
        expect(deadLetter.headers.error.toString()).toContain('intentional integration failure');
        expect(deadLetter.headers.attempts.toString()).toBe('1');
        expect(deadLetter.headers.consumerName.toString()).toBe('integration-failing-handler');
      } finally {
        clearTimeout(timeoutId);
        await mainConsumer.stop();
        await dlqConsumer.stop();
        await dlqConsumer.disconnect();
        await producer.disconnect();
      }
    },
  );

  if (!brokers.length)
    it.skip('Kafka integration skipped because KAFKA_BROKERS is unset', () => {});
});
