const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });

const migrationTarget = process.argv[2];
const isTest = migrationTarget === 'test';

if (!isTest && migrationTarget !== 'production') {
  throw new Error('Migration target must be "production" or "test".');
}

const databaseUrl = isTest
  ? process.env.IDENTITY_TEST_DATABASE_URL || process.env.TEST_DATABASE_URL
  : process.env.IDENTITY_DATABASE_URL || process.env.DATABASE_URL;

if (!databaseUrl) {
  const variableName = isTest ? 'IDENTITY_TEST_DATABASE_URL' : 'IDENTITY_DATABASE_URL';
  throw new Error(`Missing ${variableName} for Identity service migrations.`);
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
  process.stderr.write(`Identity migration failed: ${error.message}\n`);
  process.exitCode = 1;
});
