async function checkIntegrity(pool, { now = new Date(), outboxMaxAgeMinutes = 15 } = {}) {
  const result = await pool.query(
    `SELECT 'booking_total_mismatch' AS kind, id::text AS record_id
       FROM bookings
      WHERE total_price_minor <> unit_price_minor * tickets
     UNION ALL
     SELECT 'outbox_too_old' AS kind, id::text AS record_id
       FROM outbox_events
      WHERE published_at IS NULL
        AND created_at < $1::timestamptz - ($2::int * INTERVAL '1 minute')`,
    [now.toISOString(), outboxMaxAgeMinutes],
  );
  const violations = result.rows.map(({ kind, record_id: recordId }) => ({ kind, recordId }));
  return { violations, exitCode: violations.length ? 1 : 0 };
}

module.exports = { checkIntegrity };
