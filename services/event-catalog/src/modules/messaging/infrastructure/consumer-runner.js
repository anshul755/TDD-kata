const { eventEnvelopeSchema } = require('../domain/event-envelope');

function deadLetterTopic(topic) {
  const match = /^(.+)\.events\.v\d+$/.exec(topic);
  if (!match) throw new Error(`Cannot derive a DLQ topic from ${topic}.`);
  return `${match[1]}.dlq.v1`;
}

function header(value) {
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
  logger,
  maxAttempts = 5,
  baseDelayMs = 100,
  maxDelayMs = 30_000,
  sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
  random = Math.random,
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

  const consumer = kafka.consumer({ groupId });
  const active = new Set();
  let started = false;
  let stopping = false;

  async function commit(topic, partition, offset) {
    await consumer.commitOffsets([{ topic, partition, offset: (BigInt(offset) + 1n).toString() }]);
  }

  async function process(envelope) {
    const client = await pool.connect();
    let transactionOpen = false;
    try {
      await client.query('BEGIN');
      transactionOpen = true;
      const inserted = await client.query(
        `INSERT INTO processed_events (consumer_name, event_id)
         VALUES ($1, $2) ON CONFLICT (consumer_name, event_id) DO NOTHING RETURNING event_id`,
        [name, envelope.eventId],
      );
      if (!inserted.rows.length) {
        await client.query('COMMIT');
        transactionOpen = false;
        return false;
      }
      await handler(envelope, { client });
      await client.query('COMMIT');
      transactionOpen = false;
      return true;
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

  async function sendDlq({ topic, message, error, attempts, envelope, candidate }) {
    const target = deadLetterTopic(topic);
    await producer.send({
      topic: target,
      messages: [
        {
          key: message.key,
          value: message.value,
          headers: {
            ...(message.headers || {}),
            error: header(error.message || error),
            attempts: header(attempts),
            consumerName: header(name),
          },
        },
      ],
    });
    logger?.warn?.(
      {
        consumerName: name,
        eventId: envelope?.eventId || candidate?.eventId || null,
        correlationId: envelope?.correlationId || candidate?.correlationId || null,
        topic: target,
      },
      'Event Catalog record published to DLQ',
    );
  }

  async function eachMessage({ topic, partition, message }) {
    let candidate;
    let envelope;
    try {
      candidate = JSON.parse(message.value?.toString());
      envelope = eventEnvelopeSchema.parse(candidate);
    } catch (error) {
      await sendDlq({ topic, message, error, attempts: 0, candidate });
      await commit(topic, partition, message.offset);
      return;
    }

    let lastError;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        await process(envelope);
        await commit(topic, partition, message.offset);
        return;
      } catch (error) {
        lastError = error;
        logger?.warn?.(
          {
            consumerName: name,
            eventId: envelope.eventId,
            correlationId: envelope.correlationId,
            attempt,
            error,
          },
          'Event Catalog consumer handler failed',
        );
        if (attempt < maxAttempts) {
          const base = Math.min(maxDelayMs, baseDelayMs * 2 ** Math.min(attempt - 1, 20));
          await sleep(Math.max(0, Math.floor(base * (0.5 + random()))));
        }
      }
    }

    await sendDlq({ topic, message, error: lastError, attempts: maxAttempts, envelope });
    await commit(topic, partition, message.offset);
  }

  function track(context) {
    const task = eachMessage(context);
    active.add(task);
    task.then(
      () => active.delete(task),
      () => active.delete(task),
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
      await consumer.run({ autoCommit: false, eachMessage: track });
    },
    async stop() {
      if (stopping) return;
      stopping = true;
      if (started) await consumer.stop();
      await Promise.allSettled([...active]);
      await consumer.disconnect();
      if (manageProducerLifecycle && typeof producer.disconnect === 'function')
        await producer.disconnect();
      started = false;
    },
  };
}

module.exports = { createConsumerRunner, deadLetterTopic };
