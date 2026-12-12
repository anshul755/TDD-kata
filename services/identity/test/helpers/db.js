const { Pool } = require('pg');
const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../../.env') });

let testPool;

function getTestPool() {
  if (!testPool) {
    const connectionString =
      process.env.IDENTITY_TEST_DATABASE_URL || process.env.TEST_DATABASE_URL;
    if (!connectionString) {
      throw new Error('IDENTITY_TEST_DATABASE_URL is required for Identity integration tests.');
    }
    testPool = new Pool({
      connectionString,
      max: 5,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 1_000,
    });
  }
  return testPool;
}

async function resetDb(pool = getTestPool()) {
  await pool.query('TRUNCATE TABLE outbox_events, users RESTART IDENTITY CASCADE');
}

async function closeTestPool() {
  if (testPool) {
    const pool = testPool;
    testPool = undefined;
    await pool.end();
  }
}

module.exports = { closeTestPool, getTestPool, resetDb };
