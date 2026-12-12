const { Pool } = require('pg');
const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../../.env') });

let pool;
function getPool() {
  if (!pool) pool = new Pool({ connectionString: process.env.BOOKING_TEST_DATABASE_URL, max: 30 });
  return pool;
}
async function resetDb() {
  await getPool().query(
    'TRUNCATE TABLE processed_events, audit_log, outbox_events, booking_cancellations, booking_sagas, bookings, idempotency_keys RESTART IDENTITY CASCADE',
  );
}
async function closePool() {
  if (pool) {
    const current = pool;
    pool = undefined;
    await current.end();
  }
}
module.exports = { closePool, getPool, resetDb };
