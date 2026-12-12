class BookingTransaction {
  constructor(pool) {
    this.pool = pool;
  }

  async run(callback) {
    const client = await this.pool.connect();
    let started = false;
    try {
      await client.query('BEGIN');
      started = true;
      const result = await callback(client);
      await client.query('COMMIT');
      started = false;
      return result;
    } catch (error) {
      if (started) {
        try {
          await client.query('ROLLBACK');
        } catch (rollbackError) {
          error.rollbackError = rollbackError;
        }
      }
      throw error;
    } finally {
      client.release();
    }
  }

  execute(callback) {
    return this.run(callback);
  }
}

module.exports = { BookingTransaction };
