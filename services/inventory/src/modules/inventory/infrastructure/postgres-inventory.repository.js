const { AppError } = require('../../../platform/errors');

class PostgresInventoryRepository {
  async insert(client, { eventId, capacity }) {
    const inserted = await client.query(
      `INSERT INTO event_inventory (event_id, capacity, available_seats)
       VALUES ($1, $2, $2)
       ON CONFLICT (event_id) DO NOTHING
       RETURNING event_id, capacity, available_seats`,
      [eventId, capacity],
    );
    if (inserted.rowCount) return inserted.rows[0];

    const existing = await client.query(
      'SELECT event_id, capacity, available_seats FROM event_inventory WHERE event_id = $1',
      [eventId],
    );
    if (existing.rows[0]?.capacity === capacity) return existing.rows[0];
    throw new AppError('INVENTORY_CONFLICT', 'Inventory already exists with a different capacity.', 409);
  }

  async remove(client, eventId) {
    return client.query('DELETE FROM event_inventory WHERE event_id = $1', [eventId]);
  }

  async findByEventId(client, eventId) {
    const result = await client.query(
      'SELECT capacity, available_seats FROM event_inventory WHERE event_id = $1', [eventId],
    );
    return result.rows[0] && {
      capacity: result.rows[0].capacity,
      availableSeats: result.rows[0].available_seats,
    };
  }

  async findByEventIds(client, eventIds) {
    const result = await client.query(
      `SELECT event_id, capacity, available_seats
         FROM event_inventory WHERE event_id = ANY($1::uuid[])`,
      [eventIds],
    );
    return result.rows.map((row) => ({
      eventId: row.event_id,
      capacity: row.capacity,
      availableSeats: row.available_seats,
    }));
  }
}

module.exports = { PostgresInventoryRepository };
