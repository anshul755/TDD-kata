const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });

const target = process.argv[2];
const isTest = target === 'test';
if (!isTest && target !== 'production') {
  throw new Error('Migration target must be "production" or "test".');
}

const databaseUrl = isTest
  ? process.env.INVENTORY_TEST_DATABASE_URL
  : process.env.INVENTORY_DATABASE_URL;
if (!databaseUrl) {
  throw new Error(`Missing ${isTest ? 'INVENTORY_TEST_DATABASE_URL' : 'INVENTORY_DATABASE_URL'}.`);
}

async function migrate() {
  const { runner } = await import('node-pg-migrate');
  await runner({
    databaseUrl,
    dir: path.resolve(__dirname, '../migrations'),
    direction: 'up',
    migrationsTable: 'pgmigrations',
  });
}

migrate().catch((error) => {
  process.stderr.write(`Inventory migration failed: ${error.message}\n`);
  process.exitCode = 1;
});
