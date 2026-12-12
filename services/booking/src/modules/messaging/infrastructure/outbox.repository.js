async function add(client, event) {
  await client.query(
    `INSERT INTO outbox_events
      (id, aggregate_type, aggregate_id, event_type, version, payload, correlation_id)
     VALUES ($1, 'booking', $2, $3, $4, $5::jsonb, $6)`,
    [
      event.eventId,
      event.aggregateId,
      event.eventType,
      event.version,
      JSON.stringify(event.payload),
      event.correlationId,
    ],
  );
}

async function getBacklogStats(pool) {
  const { rows } = await pool.query(
    `SELECT count(*)::int AS backlog_size, min(created_at) AS oldest_unpublished_at
       FROM outbox_events
      WHERE published_at IS NULL`,
  );
  return {
    backlogSize: rows[0].backlog_size,
    oldestUnpublishedAt: rows[0].oldest_unpublished_at,
  };
}

module.exports = { add, getBacklogStats };
