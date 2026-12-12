async function checkIntegrity(pool, { now = new Date(), outboxMaxAgeMinutes = 15 } = {}) {
  const result = await pool.query(
    `WITH seat_totals AS (
       SELECT inventory.event_id, inventory.capacity, inventory.available_seats,
              COALESCE(SUM(reservation.tickets) FILTER (WHERE reservation.status = 'reserved'), 0) AS reserved_tickets
         FROM event_inventory AS inventory
         LEFT JOIN inventory_reservations AS reservation ON reservation.event_id = inventory.event_id
        GROUP BY inventory.event_id, inventory.capacity, inventory.available_seats
     )
     SELECT 'inventory_seat_mismatch' AS kind, event_id::text AS record_id
       FROM seat_totals
      WHERE available_seats <> capacity - reserved_tickets
     UNION ALL
     SELECT 'inventory_seats_out_of_bounds' AS kind, event_id::text AS record_id
       FROM event_inventory
      WHERE available_seats < 0 OR available_seats > capacity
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
