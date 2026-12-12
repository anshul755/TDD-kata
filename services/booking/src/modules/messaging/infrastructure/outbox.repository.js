async function add(client, event) {
  await client.query(
    `INSERT INTO outbox_events
      (id, aggregate_type, aggregate_id, event_type, version, payload, correlation_id)
     VALUES ($1, 'booking', $2, $3, $4, $5::jsonb, $6)`,
    [event.eventId, event.aggregateId, event.eventType, event.version,
      JSON.stringify(event.payload), event.correlationId],
  );
}

module.exports = { add };
