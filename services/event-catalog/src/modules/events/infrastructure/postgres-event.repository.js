const { EventCodeTakenError, EventNotFoundError } = require('../domain/errors');

class PostgresEventRepository {
  async insert(client, event) {
    try {
      const result = await client.query(
        `INSERT INTO events
          (id, event_code, name, description, venue, category, starts_at, unit_price_minor, currency, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING id, event_code, name, description, venue, category, starts_at,
                   unit_price_minor, currency, status`,
        [
          event.id,
          event.eventCode,
          event.name,
          event.description,
          event.venue,
          event.category,
          event.startsAt,
          event.unitPriceMinor,
          event.currency,
          event.status,
        ],
      );
      return this.toDto(result.rows[0], event.capacity);
    } catch (error) {
      if (error.code === '23505') throw new EventCodeTakenError();
      throw error;
    }
  }

  async findByIdForUpdate(client, id) {
    const result = await client.query(
      `SELECT id, event_code, name, description, venue, category, starts_at,
              unit_price_minor, currency, status
         FROM events WHERE id = $1 AND status = 'active' FOR UPDATE`, [id],
    );
    if (!result.rowCount) throw new EventNotFoundError();
    const row = result.rows[0];
    return {
      id: row.id,
      eventCode: row.event_code,
      name: row.name,
      description: row.description,
      venue: row.venue,
      category: row.category,
      startsAt: row.starts_at.toISOString(),
      unitPriceMinor: Number(row.unit_price_minor),
      currency: row.currency,
      status: row.status,
    };
  }

  async findBookingQuote(client, id) {
    const result = await client.query(
      `SELECT id, event_code, name, starts_at, unit_price_minor, currency, status
         FROM events WHERE id = $1`,
      [id],
    );
    if (!result.rowCount || result.rows[0].status !== 'active') throw new EventNotFoundError();
    const row = result.rows[0];
    return {
      id: row.id,
      eventCode: row.event_code,
      name: row.name,
      startsAt: row.starts_at.toISOString(),
      unitPriceMinor: Number(row.unit_price_minor),
      currency: row.currency,
      status: row.status,
    };
  }

  async update(client, event) {
    try {
      const result = await client.query(
        `UPDATE events SET event_code=$2, name=$3, description=$4, venue=$5, category=$6,
                starts_at=$7, unit_price_minor=$8, updated_at=now()
          WHERE id=$1 AND status='active'
          RETURNING id, event_code, name, description, venue, category, starts_at,
                    unit_price_minor, currency, status`,
        [event.id, event.eventCode, event.name, event.description, event.venue, event.category, event.startsAt, event.unitPriceMinor],
      );
      if (!result.rowCount) throw new EventNotFoundError();
      return this.toDto(result.rows[0], event.capacity);
    } catch (error) {
      if (error.code === '23505') throw new EventCodeTakenError();
      throw error;
    }
  }

  async softDelete(client, id) {
    const result = await client.query(
      `UPDATE events SET status='deleted', updated_at=now() WHERE id=$1 AND status='active'`, [id],
    );
    if (!result.rowCount) throw new EventNotFoundError();
  }

  toDto(row, capacity) {
    return {
      id: row.id,
      eventCode: row.event_code,
      name: row.name,
      description: row.description,
      venue: row.venue,
      category: row.category,
      startsAt: row.starts_at.toISOString(),
      unitPriceMinor: Number(row.unit_price_minor),
      currency: row.currency,
      capacity,
      availableSeats: capacity,
      status: row.status,
    };
  }
}

module.exports = { PostgresEventRepository };
