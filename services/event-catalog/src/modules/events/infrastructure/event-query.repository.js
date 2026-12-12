const SORT_COLUMNS = Object.freeze({ startsAt: 'starts_at', price: 'unit_price_minor' });

class EventQueryRepository {
  constructor(pool) { this.pool = pool; }

  async search(filters) {
    const { pool } = this;
    const values = [filters.now];
    const clauses = ["status = 'active'", 'starts_at > $1'];
    const add = (sql, value) => {
      values.push(value);
      clauses.push(sql.replace('?', `$${values.length}`));
    };
    if (filters.namePattern !== undefined) add('name ILIKE ? ESCAPE chr(92)', filters.namePattern);
    if (filters.venuePattern !== undefined) add('venue ILIKE ? ESCAPE chr(92)', filters.venuePattern);
    if (filters.category !== undefined) add('lower(category) = lower(?)', filters.category);
    if (filters.dateFrom !== undefined) add('starts_at >= ?', filters.dateFrom);
    if (filters.dateTo !== undefined) {
      add(filters.dateToIsDate
        ? 'starts_at < ((?::date + INTERVAL \'1 day\') AT TIME ZONE \'UTC\')'
        : 'starts_at <= ?', filters.dateTo);
    }
    if (filters.minPriceMinor !== undefined) add('unit_price_minor >= ?', filters.minPriceMinor);
    if (filters.maxPriceMinor !== undefined) add('unit_price_minor <= ?', filters.maxPriceMinor);

    const where = clauses.join(' AND ');
    const count = await pool.query(`SELECT count(*)::int AS total FROM events WHERE ${where}`, values);
    const sortColumn = SORT_COLUMNS[filters.sortBy];
    const direction = filters.order.toUpperCase();
    const limitIndex = values.length + 1;
    const offsetIndex = values.length + 2;
    const offset = (filters.page - 1) * filters.pageSize;
    const result = await pool.query(
      `SELECT id, event_code, name, description, venue, category, starts_at,
              unit_price_minor, currency, status
         FROM events WHERE ${where}
         ORDER BY ${sortColumn} ${direction}, id ASC
         LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
      [...values, filters.pageSize, offset],
    );
    return {
      total: count.rows[0].total,
      items: result.rows.map((row) => ({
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
      })),
    };
  }
}

module.exports = { EventQueryRepository };
