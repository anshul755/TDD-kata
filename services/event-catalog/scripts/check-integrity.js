const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });
const { createPool } = require('../src/platform/db');
const { checkIntegrity } = require('../src/platform/integrity-checker');

async function main({ env = process.env, now = new Date() } = {}) {
  const databaseUrl = env.CATALOG_DATABASE_URL;
  if (!databaseUrl)
    throw new Error('CATALOG_DATABASE_URL is required for the Event Catalog integrity check.');
  const outboxMaxAgeMinutes = Number(env.INTEGRITY_OUTBOX_MAX_AGE_MINUTES || 15);
  const pool = createPool({ databaseUrl });
  try {
    const report = await checkIntegrity(pool, { now, outboxMaxAgeMinutes });
    process.stdout.write(`${JSON.stringify({ service: 'event-catalog', ...report })}\n`);
    if (report.exitCode) process.exitCode = 1;
    return report;
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(`Event Catalog integrity check failed: ${error.message}\n`);
    process.exitCode = 1;
  });
}

module.exports = { main };
