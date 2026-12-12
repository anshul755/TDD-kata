const { TOPICS } = require('../topics');
const { createConsumerRunner } = require('../infrastructure/consumer-runner');

function createAuditLogHandler() {
  return async (envelope, { client }) => {
    await client.query(
      `INSERT INTO audit_log (event_id, event_type, aggregate_id, payload, occurred_at)
       VALUES ($1, $2, $3, $4::jsonb, $5)
       ON CONFLICT (event_id) DO NOTHING`,
      [
        envelope.eventId,
        envelope.eventType,
        envelope.aggregateId,
        JSON.stringify(envelope.payload),
        envelope.occurredAt,
      ],
    );
  };
}

function createAuditLogConsumer(options) {
  return createConsumerRunner({
    ...options,
    name: 'audit-log',
    groupId: options.groupId || 'audit-log-v1',
    topics: [TOPICS.USER, TOPICS.EVENT, TOPICS.BOOKING],
    handler: createAuditLogHandler(),
  });
}

module.exports = { createAuditLogConsumer, createAuditLogHandler };
