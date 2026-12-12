const { AppError } = require('../../../platform/errors');

class PostgresInventoryRepository {
  async insert(client, { eventId, capacity, event }) {
    const inserted = await client.query(
      `INSERT INTO event_inventory (event_id, capacity, available_seats)
       VALUES ($1, $2, $2)
       ON CONFLICT (event_id) DO NOTHING
       RETURNING event_id, capacity, available_seats`,
      [eventId, capacity],
    );
    if (inserted.rowCount) {
      if (event) await this.upsertEventProjection(client, eventId, event);
      return inserted.rows[0];
    }

    const existing = await client.query(
      'SELECT event_id, capacity, available_seats FROM event_inventory WHERE event_id = $1',
      [eventId],
    );
    if (existing.rows[0]?.capacity === capacity) {
      if (event) await this.upsertEventProjection(client, eventId, event);
      return existing.rows[0];
    }
    throw new AppError('INVENTORY_CONFLICT', 'Inventory already exists with a different capacity.', 409);
  }

  async remove(client, eventId) {
    await client.query('DELETE FROM event_inventory WHERE event_id = $1', [eventId]);
    return client.query('DELETE FROM event_catalog_projection WHERE event_id = $1', [eventId]);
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

  async upsertEventProjection(client, eventId, event) {
    await client.query(
      `INSERT INTO event_catalog_projection
        (event_id,event_code,name,description,venue,category,starts_at,unit_price_minor,currency,status)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON CONFLICT(event_id) DO UPDATE SET event_code=EXCLUDED.event_code, name=EXCLUDED.name,
         description=EXCLUDED.description, venue=EXCLUDED.venue, category=EXCLUDED.category,
         starts_at=EXCLUDED.starts_at, unit_price_minor=EXCLUDED.unit_price_minor,
         currency=EXCLUDED.currency, status=EXCLUDED.status, updated_at=now()`,
      [eventId, event.eventCode, event.name, event.description || '', event.venue, event.category,
        event.startsAt, event.unitPriceMinor, event.currency || 'INR', event.status || 'active'],
    );
  }

  async findByIdForUpdate(client, eventId) {
    const result = await client.query(
      `SELECT event_id, event_code, name, description, venue, category, starts_at,
              unit_price_minor, currency, status
         FROM event_catalog_projection WHERE event_id=$1 FOR UPDATE`,
      [eventId],
    );
    if (!result.rowCount) return null;
    const row = result.rows[0];
    return {
      eventId: row.event_id,
      eventCode: row.event_code,
      name: row.name,
      description: row.description,
      venue: row.venue,
      category: row.category,
      startsAt: row.starts_at,
      unitPriceMinor: row.unit_price_minor,
      currency: row.currency,
      status: row.status,
    };
  }

  async addSeats(client, eventId, seats) {
    const result = await client.query(
      `UPDATE event_inventory SET capacity=capacity+$2, available_seats=available_seats+$2
        WHERE event_id=$1 RETURNING capacity, available_seats`,
      [eventId, seats],
    );
    if (!result.rowCount) return null;
    return { capacity: result.rows[0].capacity, availableSeats: result.rows[0].available_seats };
  }

  async reserve(client, { reservationId, eventId, tickets }) {
    const existing = await client.query(
      `SELECT reservation_id, event_id, tickets, status
         FROM inventory_reservations WHERE reservation_id = $1 FOR UPDATE`,
      [reservationId],
    );
    if (existing.rowCount) {
      const row = existing.rows[0];
      if (row.event_id !== eventId || row.tickets !== tickets || row.status !== 'reserved') {
        const { AppError } = require('../../../platform/errors');
        throw new AppError('IDEMPOTENCY_CONFLICT', 'Reservation id was reused with different data.', 409);
      }
      return { ...(await this.findByEventId(client, eventId)), replayed: true };
    }

    const inventory = await client.query(
      `UPDATE event_inventory
          SET available_seats = available_seats - $2
        WHERE event_id = $1 AND available_seats >= $2
        RETURNING capacity, available_seats`,
      [eventId, tickets],
    );
    if (!inventory.rowCount) {
      const exists = await client.query('SELECT 1 FROM event_inventory WHERE event_id = $1', [eventId]);
      if (!exists.rowCount) {
        const { EventNotFoundError } = require('../../../platform/errors');
        throw new EventNotFoundError();
      }
      const { InsufficientSeatsError } = require('../../../platform/errors');
      throw new InsufficientSeatsError();
    }
    await client.query(
      `INSERT INTO inventory_reservations (reservation_id, event_id, tickets, status)
       VALUES ($1, $2, $3, 'reserved')`,
      [reservationId, eventId, tickets],
    );
    return { capacity: inventory.rows[0].capacity, availableSeats: inventory.rows[0].available_seats, replayed: false };
  }

  async release(client, reservationId) {
    const found = await client.query(
      `SELECT reservation_id, event_id, tickets, status
         FROM inventory_reservations WHERE reservation_id = $1 FOR UPDATE`,
      [reservationId],
    );
    if (!found.rowCount || found.rows[0].status === 'released') return null;
    const reservation = found.rows[0];
    const restored = await client.query(
      `UPDATE event_inventory
          SET available_seats = available_seats + $2
        WHERE event_id = $1 AND available_seats <= capacity - $2
        RETURNING available_seats, capacity`,
      [reservation.event_id, reservation.tickets],
    );
    if (!restored.rowCount) {
      throw new AppError(
        'INVENTORY_INVARIANT_VIOLATION',
        'Releasing this reservation would exceed event capacity.',
        500,
      );
    }
    await client.query(
      `UPDATE inventory_reservations SET status = 'released', updated_at = now() WHERE reservation_id = $1`,
      [reservationId],
    );
    return { eventId: reservation.event_id, tickets: reservation.tickets };
  }
}

module.exports = { PostgresInventoryRepository };
