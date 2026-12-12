const { eventEnvelopeSchema } = require('../domain/event-envelope');

function aggregateTypeFor(eventType) {
  if (/^Event[A-Z]/.test(eventType)) return 'event';
  throw new TypeError(`Unsupported Event Catalog outbox event type: ${eventType}`);
}

async function add(client, envelope) {
  const event = eventEnvelopeSchema.parse(envelope);
  const aggregateType = aggregateTypeFor(event.eventType);
  await client.query(
    `INSERT INTO outbox_events
      (id, aggregate_type, aggregate_id, event_type, version, payload, correlation_id)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)`,
    [
      event.eventId,
      aggregateType,
      event.aggregateId,
      event.eventType,
      event.version,
      JSON.stringify(event.payload),
      event.correlationId,
    ],
  );
}

module.exports = { add };
