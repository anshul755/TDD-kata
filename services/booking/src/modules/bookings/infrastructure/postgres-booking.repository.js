class PostgresBookingRepository {
  async countConfirmedBookings(client, eventId) {
    const result = await client.query(
      `SELECT count(*)::int AS count FROM bookings WHERE event_id = $1 AND status = 'confirmed'`,
      [eventId],
    );
    return result.rows[0].count;
  }
}

module.exports = { PostgresBookingRepository };
