const { eventEnvelopeSchema } = require('../domain/event-envelope');
const { messageKeyForEvent, topicForEventType } = require('../topics');

function toEnvelope(row) {
  const payload = typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload;
  const occurredAt = row.created_at instanceof Date
    ? row.created_at.toISOString()
    : new Date(row.created_at).toISOString();
  return eventEnvelopeSchema.parse({
    eventId: row.id,
    eventType: row.event_type,
    version: row.version,
    occurredAt,
    aggregateId: row.aggregate_id,
    correlationId: row.correlation_id,
    payload,
  });
}

async function publishBatch({ pool, producer, batchSize = 100, logger }) {
  const client = await pool.connect();
  let transactionStarted = false;
  let publishedCount = 0;
  try {
    await client.query('BEGIN');
    transactionStarted = true;
    const selected = await client.query(
      `SELECT id, aggregate_type, aggregate_id, event_type, version, payload, correlation_id, created_at FROM outbox_events WHERE published_at IS NULL AND failed_at IS NULL ORDER BY created_at, id LIMIT $1 FOR UPDATE SKIP LOCKED`,
      [batchSize],
    );

    for (const row of selected.rows) {
      let envelope;
      let topic;
      let key;
      try {
        envelope = toEnvelope(row);
        topic = topicForEventType(envelope.eventType);
        key = messageKeyForEvent(envelope.eventType, envelope.payload, envelope.aggregateId);
      } catch (error) {
        await client.query(
          `UPDATE outbox_events
              SET failed_at = now(), failed_reason = $2
            WHERE id = $1 AND published_at IS NULL`,
          [row.id, String(error.message).slice(0, 1000)],
        );
        logger?.warn?.({ outboxEventId: row.id, eventType: row.event_type, error: error.message }, 'Quarantined invalid outbox event');
        continue;
      }

      await producer.send({
        topic,
        messages: [{
          key,
          value: JSON.stringify(envelope),
          headers: {
            eventType: envelope.eventType,
            correlationId: envelope.correlationId || '',
          },
        }],
      });
      await client.query('UPDATE outbox_events SET published_at = now() WHERE id = $1', [row.id]);
      publishedCount += 1;
    }

    await client.query('COMMIT');
    transactionStarted = false;
    return publishedCount;
  } catch (error) {
    if (transactionStarted) {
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

function createRelayLoop({ publishBatch: publish, intervalMs = 1000, logger, random = Math.random, maxBackoffMs = 60_000 }) {
  let running = false;
  let timer = null;
  let inFlight = null;
  let consecutiveFailures = 0;

  function nextDelay() {
    if (consecutiveFailures === 0) return intervalMs;
    const base = Math.min(maxBackoffMs, intervalMs * (2 ** Math.min(consecutiveFailures - 1, 16)));
    return Math.max(1, Math.floor(base * (0.5 + random())));
  }

  async function tick() {
    if (!running) return;
    inFlight = (async () => {
      try {
        await publish();
        consecutiveFailures = 0;
      } catch (error) {
        consecutiveFailures += 1;
        logger?.error?.({ error, consecutiveFailures }, 'Outbox relay batch failed');
      } finally {
        inFlight = null;
        if (running) timer = setTimeout(() => { void tick(); }, nextDelay());
      }
    })();
    await inFlight;
  }

  return {
    start() {
      if (running) return;
      running = true;
      void tick();
    },
    async stop() {
      running = false;
      if (timer) clearTimeout(timer);
      timer = null;
      if (inFlight) await inFlight;
    },
  };
}

module.exports = { createRelayLoop, publishBatch, toEnvelope };
