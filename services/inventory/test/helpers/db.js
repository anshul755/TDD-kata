const { Pool } = require('pg');
const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../../.env') });

let testPool;

function getTestPool() {
  if (!testPool) {
    const connectionString = process.env.INVENTORY_TEST_DATABASE_URL;
    if (!connectionString) {
      throw new Error('INVENTORY_TEST_DATABASE_URL is required for Inventory tests.');
    }
    testPool = new Pool({ connectionString, max: 5, connectionTimeoutMillis: 1000 });
  }
  return testPool;
}

async function resetDb(pool = getTestPool()) {
  await pool.query('TRUNCATE TABLE audit_log, processed_events, outbox_events, inventory_reservations, event_inventory, event_catalog_projection RESTART IDENTITY CASCADE');
}

async function closeTestPool() {
  if (!testPool) return;
  const pool = testPool;
  testPool = undefined;
  await pool.end();
}

module.exports = { closeTestPool, getTestPool, resetDb };
