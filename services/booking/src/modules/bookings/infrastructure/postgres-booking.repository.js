class PostgresBookingRepository {
  async insertIdempotency(client, { userId, operation, key, fingerprint }) {
    const result = await client.query(
      `INSERT INTO idempotency_keys (user_id, operation, key, request_fingerprint)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, operation, key) DO NOTHING
       RETURNING id, user_id, operation, key, request_fingerprint, response_status, response_body`,
      [userId, operation, key, fingerprint],
    );
    return result.rows[0] || null;
  }

  async findIdempotencyForUpdate(client, { userId, operation, key }) {
    const result = await client.query(
      `SELECT id, user_id, operation, key, request_fingerprint, response_status, response_body
         FROM idempotency_keys
        WHERE user_id = $1 AND operation = $2 AND key = $3
        FOR UPDATE`,
      [userId, operation, key],
    );
    return result.rows[0] || null;
  }

  async createSaga(client, saga) {
    const result = await client.query(
      `INSERT INTO booking_sagas
        (id, user_id, event_id, idempotency_key_id, reservation_id, request_fingerprint, tickets)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [saga.id, saga.userId, saga.eventId, saga.idempotencyKeyId, saga.reservationId,
        saga.fingerprint, saga.tickets],
    );
    return this.mapSaga(result.rows[0]);
  }

  async findByReservationId(client, reservationId) {
    const result = await client.query(
      `SELECT id, event_id, user_id, tickets, unit_price_minor, total_price_minor,
              currency, status, booked_at, cancelled_at, event_name, event_code, starts_at
         FROM bookings WHERE reservation_id = $1`,
      [reservationId],
    );
    return result.rows[0] ? this.mapBooking(result.rows[0]) : null;
  }

  async findSagaByIdempotencyId(client, idempotencyKeyId, { forUpdate = false } = {}) {
    const result = await client.query(
      `SELECT * FROM booking_sagas WHERE idempotency_key_id = $1 ${forUpdate ? 'FOR UPDATE' : ''}`,
      [idempotencyKeyId],
    );
    return result.rows[0] ? this.mapSaga(result.rows[0]) : null;
  }

  async findSagaForUpdate(client, sagaId) {
    const result = await client.query('SELECT * FROM booking_sagas WHERE id = $1 FOR UPDATE', [sagaId]);
    return result.rows[0] ? this.mapSaga(result.rows[0]) : null;
  }

  async saveQuote(client, sagaId, quote, totalPriceMinor) {
    const result = await client.query(
      `UPDATE booking_sagas
          SET event_name = $2, event_code = $3, starts_at = $4,
              unit_price_minor = $5, total_price_minor = $6, currency = $7, updated_at = now()
        WHERE id = $1 AND status = 'pending'
        RETURNING *`,
      [sagaId, quote.name, quote.eventCode, quote.startsAt, quote.unitPriceMinor,
        totalPriceMinor, quote.currency || 'INR'],
    );
    return result.rows[0] ? this.mapSaga(result.rows[0]) : null;
  }

  async insertBooking(client, booking) {
    const result = await client.query(
      `INSERT INTO bookings
        (event_id, user_id, tickets, unit_price_minor, total_price_minor, currency,
         status, booked_at, cancelled_at, reservation_id, event_name, event_code, starts_at)
       VALUES ($1, $2, $3, $4, $5, $6, 'confirmed', $7, NULL, $8, $9, $10, $11)
       RETURNING id, event_id, user_id, tickets, unit_price_minor, total_price_minor,
                 currency, status, booked_at, cancelled_at, event_name, event_code, starts_at`,
      [booking.eventId, booking.userId, booking.tickets, booking.unitPriceMinor,
        booking.totalPriceMinor, booking.currency, booking.bookedAt, booking.reservationId,
        booking.eventName, booking.eventCode, booking.startsAt],
    );
    const row = result.rows[0];
    return this.mapBooking(row);
  }

  mapBooking(row) {
    return {
      id: row.id,
      eventId: row.event_id,
      eventName: row.event_name,
      eventCode: row.event_code,
      startsAt: row.starts_at instanceof Date ? row.starts_at.toISOString() : row.starts_at,
      tickets: row.tickets,
      unitPriceMinor: Number(row.unit_price_minor),
      totalPriceMinor: Number(row.total_price_minor),
      currency: row.currency,
      bookedAt: row.booked_at instanceof Date ? row.booked_at.toISOString() : row.booked_at,
      status: row.status,
      cancelledAt: row.cancelled_at instanceof Date ? row.cancelled_at.toISOString() : row.cancelled_at,
    };
  }

  async listByUserId(client, userId) {
    const result = await client.query(
      `SELECT id, event_id, user_id, tickets, unit_price_minor, total_price_minor,
              currency, status, booked_at, cancelled_at, event_name, event_code, starts_at
         FROM bookings WHERE user_id = $1 ORDER BY booked_at DESC, id DESC`,
      [userId],
    );
    return result.rows.map((row) => this.mapBooking(row));
  }

  async markSagaConfirmed(client, sagaId) {
    await client.query(
      `UPDATE booking_sagas SET status = 'confirmed', updated_at = now() WHERE id = $1`,
      [sagaId],
    );
  }

  async findById(client, bookingId) {
    const result = await client.query(
      `SELECT id, event_id, user_id, tickets, unit_price_minor, total_price_minor,
              currency, status, booked_at, cancelled_at, event_name, event_code, starts_at
         FROM bookings WHERE id = $1`,
      [bookingId],
    );
    return result.rows[0] ? this.mapBooking(result.rows[0]) : null;
  }

  async findByIdForUpdate(client, bookingId) {
    const result = await client.query(
      `SELECT id, event_id, user_id, tickets, unit_price_minor, total_price_minor,
              currency, status, booked_at, cancelled_at, event_name, event_code, starts_at,
              reservation_id
         FROM bookings WHERE id = $1 FOR UPDATE`,
      [bookingId],
    );
    if (!result.rows[0]) return null;
    const booking = this.mapBooking(result.rows[0]);
    return { ...booking, userId: result.rows[0].user_id, reservationId: result.rows[0].reservation_id };
  }

  async findCancellationForUpdate(client, bookingId) {
    const result = await client.query(
      `SELECT id, booking_id, reservation_id, event_id, user_id, tickets, requested_at, status
         FROM booking_cancellations WHERE booking_id = $1 FOR UPDATE`,
      [bookingId],
    );
    const row = result.rows[0];
    return row && {
      id: row.id,
      bookingId: row.booking_id,
      reservationId: row.reservation_id,
      eventId: row.event_id,
      userId: row.user_id,
      tickets: row.tickets,
      requestedAt: row.requested_at instanceof Date ? row.requested_at : new Date(row.requested_at),
      status: row.status,
    };
  }

  async createCancellation(client, cancellation) {
    const result = await client.query(
      `INSERT INTO booking_cancellations
        (id, booking_id, reservation_id, event_id, user_id, tickets, requested_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       RETURNING id, booking_id, reservation_id, event_id, user_id, tickets, requested_at, status`,
      [cancellation.id, cancellation.bookingId, cancellation.reservationId, cancellation.eventId,
        cancellation.userId, cancellation.tickets, cancellation.requestedAt],
    );
    const row = result.rows[0];
    return {
      id: row.id,
      bookingId: row.booking_id,
      reservationId: row.reservation_id,
      eventId: row.event_id,
      userId: row.user_id,
      tickets: row.tickets,
      requestedAt: row.requested_at instanceof Date ? row.requested_at : new Date(row.requested_at),
      status: row.status,
    };
  }

  async cancel(client, bookingId, cancelledAt) {
    const result = await client.query(
      `UPDATE bookings SET status = 'cancelled', cancelled_at = $2
        WHERE id = $1 AND status = 'confirmed'
        RETURNING id, event_id, tickets, unit_price_minor, total_price_minor, currency,
                  booked_at, status, cancelled_at, event_name, event_code, starts_at`,
      [bookingId, cancelledAt],
    );
    return result.rows[0] ? this.mapBooking(result.rows[0]) : null;
  }

  async completeCancellation(client, bookingId, completedAt) {
    await client.query(
      `UPDATE booking_cancellations
          SET status = 'completed', completed_at = $2, updated_at = now()
        WHERE booking_id = $1 AND status = 'pending'`,
      [bookingId, completedAt],
    );
  }

  async storeIdempotencyResponse(client, idempotencyKeyId, status, body) {
    if (!idempotencyKeyId) return;
    await client.query(
      `UPDATE idempotency_keys SET response_status = $2, response_body = $3::jsonb WHERE id = $1`,
      [idempotencyKeyId, status, JSON.stringify(body)],
    );
  }

  async deleteSaga(client, sagaId) {
    await client.query('DELETE FROM booking_sagas WHERE id = $1 AND status = \'pending\'', [sagaId]);
  }

  async deleteIdempotency(client, idempotencyKeyId) {
    if (idempotencyKeyId) await client.query('DELETE FROM idempotency_keys WHERE id = $1', [idempotencyKeyId]);
  }

  mapSaga(row) {
    return {
      id: row.id,
      userId: row.user_id,
      eventId: row.event_id,
      idempotencyKeyId: row.idempotency_key_id,
      reservationId: row.reservation_id,
      fingerprint: row.request_fingerprint,
      tickets: row.tickets,
      eventName: row.event_name,
      eventCode: row.event_code,
      startsAt: row.starts_at instanceof Date ? row.starts_at.toISOString() : row.starts_at,
      unitPriceMinor: row.unit_price_minor === null ? null : Number(row.unit_price_minor),
      totalPriceMinor: row.total_price_minor === null ? null : Number(row.total_price_minor),
      currency: row.currency,
      status: row.status,
    };
  }

  async countConfirmedBookings(client, eventId) {
    const result = await client.query(
      `SELECT count(*)::int AS count FROM bookings WHERE event_id = $1 AND status = 'confirmed'`,
      [eventId],
    );
    return result.rows[0].count;
  }
}

module.exports = { PostgresBookingRepository };
