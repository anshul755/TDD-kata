const { afterAll, beforeEach, describe, expect, it } = require('@jest/globals');
const { closePool, getPool, resetDb } = require('./helpers/db');

const userId = 'b0000000-0000-4000-8000-000000000001';

beforeEach(resetDb);
afterAll(closePool);

describe('Booking idempotency storage', () => {
  it('enforces uniqueness by user, operation, and key', async () => {
    const pool = getPool();
    const values = [userId, 'create-booking', 'idem-key-001', 'fingerprint-a'];
    await pool.query(
      `INSERT INTO idempotency_keys (user_id, operation, key, request_fingerprint)
       VALUES ($1, $2, $3, $4)`,
      values,
    );

    await expect(pool.query(
      `INSERT INTO idempotency_keys (user_id, operation, key, request_fingerprint)
       VALUES ($1, $2, $3, $4)`,
      values,
    )).rejects.toMatchObject({ code: '23505' });

    await expect(pool.query(
      `INSERT INTO idempotency_keys (user_id, operation, key, request_fingerprint)
       VALUES ($1, $2, $3, $4)`,
      [userId, 'cancel-booking', 'idem-key-001', 'fingerprint-b'],
    )).resolves.toMatchObject({ rowCount: 1 });
  });

  it('resetDb truncates idempotency rows along with Booking tables', async () => {
    const pool = getPool();
    await pool.query(
      `INSERT INTO idempotency_keys (user_id, operation, key, request_fingerprint)
       VALUES ($1, 'create-booking', 'idem-key-002', 'fingerprint-c')`,
      [userId],
    );

    await resetDb();

    const result = await pool.query('SELECT count(*)::int AS count FROM idempotency_keys');
    expect(result.rows[0].count).toBe(0);
  });
});
