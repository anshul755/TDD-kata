const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });

const target = process.argv[2];
const isTest = target === 'test';
if (!isTest && target !== 'production') throw new Error('Migration target must be "production" or "test".');
const databaseUrl = isTest ? process.env.BOOKING_TEST_DATABASE_URL : process.env.BOOKING_DATABASE_URL;
if (!databaseUrl) throw new Error(`Missing ${isTest ? 'BOOKING_TEST_DATABASE_URL' : 'BOOKING_DATABASE_URL'}.`);

(async () => {
  const { runner } = await import('node-pg-migrate');
  await runner({ databaseUrl, dir: path.resolve(__dirname, '../migrations'), direction: 'up', migrationsTable: 'pgmigrations' });
})().catch((error) => {
  process.stderr.write(`Booking migration failed: ${error.message}\n`);
  process.exitCode = 1;
});
