const { eventEnvelopeSchema } = require('../domain/event-envelope');
const { systemClock } = require('../../../platform/clock');

function deadLetterTopic(topic) {
  const match = /^(.+)\.events\.v\d+$/.exec(topic);
  if (!match) throw new Error(`Cannot derive a DLQ topic from ${topic}.`);
  return `${match[1]}.dlq.v1`;
}

function asHeader(value) {
  return Buffer.from(String(value));
}

function createConsumerRunner({
  kafka,
  pool,
  producer,
  name,
  groupId,
  topics,
  handler,
  maxAttempts = 5,
  baseDelayMs = 100,
  logger,
  clock = systemClock,
  sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
  random = Math.random,
  maxDelayMs = 30_000,
  manageProducerLifecycle = true,
}) {
  if (
    !name ||
    !groupId ||
    !Array.isArray(topics) ||
    topics.length === 0 ||
    typeof handler !== 'function'
  ) {
    throw new TypeError('Consumer name, groupId, topics, and handler are required.');
  }
  if (!Number.isSafeInteger(maxAttempts) || maxAttempts < 1) {
    throw new TypeError('maxAttempts must be a positive safe integer.');
  }

  const consumer = kafka.consumer({ groupId });
  const activeHandlers = new Set();
  let started = false;
  let stopping = false;

  async function commitOffset(topic, partition, offset) {
    await consumer.commitOffsets([{ topic, partition, offset: (BigInt(offset) + 1n).toString() }]);
  }

  async function publishDeadLetter({
    topic,
    message,
    error,
    attempts,
    envelope,
    eventId,
    correlationId,
  }) {
    await producer.send({
      topic: deadLetterTopic(topic),
      messages: [
        {
          key: message.key,
          value: message.value,
          headers: {
            ...(message.headers || {}),
            error: asHeader(error.message || error),
            attempts: asHeader(attempts),
            consumerName: asHeader(name),
            failedAt: asHeader(clock.now().toISOString()),
          },
        },
      ],
    });
    logger?.warn?.(
      {
        consumerName: name,
        topic: deadLetterTopic(topic),
        eventId: eventId || envelope?.eventId || null,
        correlationId: correlationId || envelope?.correlationId || null,
        attempts,
      },
      'Kafka record published to DLQ',
    );
  }

  async function processTransaction(envelope) {
    const client = await pool.connect();
    let transactionOpen = false;
    try {
      await client.query('BEGIN');
      transactionOpen = true;
      const inserted = await client.query(
        `INSERT INTO processed_events (consumer_name, event_id)
         VALUES ($1, $2)
         ON CONFLICT (consumer_name, event_id) DO NOTHING
         RETURNING event_id`,
        [name, envelope.eventId],
      );
      if (inserted.rows.length === 0) {
        await client.query('COMMIT');
        transactionOpen = false;
        return 'duplicate';
      }

      await handler(envelope, { client });
      await client.query('COMMIT');
      transactionOpen = false;
      return 'processed';
    } catch (error) {
      if (transactionOpen) {
        try {
          await client.query('ROLLBACK');
        } catch (rollbackError) {
          error.rollbackError = rollbackError;
        }
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async function handleMessage({ topic, partition, message }) {
    let envelope;
    let candidate;
    try {
      const raw = message.value?.toString();
      candidate = JSON.parse(raw);
      envelope = eventEnvelopeSchema.parse(candidate);
    } catch (error) {
      await publishDeadLetter({
        topic,
        message,
        error,
        attempts: 0,
        eventId: candidate?.eventId,
        correlationId: candidate?.correlationId,
      });
      await commitOffset(topic, partition, message.offset);
      return;
    }

    let lastError;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const outcome = await processTransaction(envelope);
        await commitOffset(topic, partition, message.offset);
        if (outcome === 'duplicate') {
          logger?.debug?.(
            { consumerName: name, eventId: envelope.eventId },
            'Duplicate Kafka record skipped',
          );
        }
        return;
      } catch (error) {
        lastError = error;
        logger?.warn?.(
          {
            consumerName: name,
            topic,
            eventId: envelope.eventId,
            correlationId: envelope.correlationId,
            attempt,
            error,
          },
          'Kafka consumer handler failed',
        );
        if (attempt < maxAttempts) {
          const baseDelay = Math.min(maxDelayMs, baseDelayMs * 2 ** Math.min(attempt - 1, 20));
          const delay = Math.max(0, Math.floor(baseDelay * (0.5 + random())));
          await sleep(delay);
        }
      }
    }

    await publishDeadLetter({ topic, message, error: lastError, attempts: maxAttempts, envelope });
    await commitOffset(topic, partition, message.offset);
    logger?.error?.(
      {
        consumerName: name,
        topic,
        eventId: envelope.eventId,
        correlationId: envelope.correlationId,
        attempts: maxAttempts,
        error: lastError,
      },
      'Kafka record sent to DLQ',
    );
  }

  function trackMessage(messageContext) {
    const task = handleMessage(messageContext);
    activeHandlers.add(task);
    task.then(
      () => activeHandlers.delete(task),
      () => activeHandlers.delete(task),
    );
    return task;
  }

  return {
    async start() {
      if (started || stopping) return;
      await consumer.connect();
      if (manageProducerLifecycle && typeof producer.connect === 'function')
        await producer.connect();
      for (const topic of topics) await consumer.subscribe({ topic, fromBeginning: false });
      started = true;
      await consumer.run({ autoCommit: false, eachMessage: trackMessage });
    },
    async stop() {
      if (stopping) return;
      stopping = true;
      if (started) await consumer.stop();
      await Promise.allSettled([...activeHandlers]);
      await consumer.disconnect();
      if (manageProducerLifecycle && typeof producer.disconnect === 'function')
        await producer.disconnect();
      started = false;
    },
  };
}

module.exports = { createConsumerRunner, deadLetterTopic };
