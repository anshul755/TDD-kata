const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });

module.exports = async function globalSetup() {
  const databaseUrl =
    process.env.IDENTITY_TEST_DATABASE_URL || process.env.TEST_DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('IDENTITY_TEST_DATABASE_URL is required to run the Identity Jest suite.');
  }

  const { runner } = await import('node-pg-migrate');
  await runner({
    databaseUrl,
    dir: path.resolve(__dirname, '../migrations'),
    direction: 'up',
    migrationsTable: 'pgmigrations',
  });
};
