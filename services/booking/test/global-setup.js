const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });

module.exports = async function globalSetup() {
  const databaseUrl = process.env.BOOKING_TEST_DATABASE_URL;
  if (!databaseUrl) throw new Error('BOOKING_TEST_DATABASE_URL is required for Booking tests.');
  const { runner } = await import('node-pg-migrate');
  await runner({ databaseUrl, dir: path.resolve(__dirname, '../migrations'), direction: 'up', migrationsTable: 'pgmigrations' });
};
