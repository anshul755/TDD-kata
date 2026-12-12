const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });
const { createPool } = require('../src/platform/db');
const { checkIntegrity } = require('../src/platform/integrity-checker');

async function main({ env = process.env, now = new Date() } = {}) {
  const databaseUrl = env.IDENTITY_DATABASE_URL;
  if (!databaseUrl)
    throw new Error('IDENTITY_DATABASE_URL is required for the Identity integrity check.');
  const pool = createPool({ databaseUrl });
  try {
    const report = await checkIntegrity(pool, {
      now,
      outboxMaxAgeMinutes: Number(env.INTEGRITY_OUTBOX_MAX_AGE_MINUTES || 15),
    });
    process.stdout.write(`${JSON.stringify({ service: 'identity', ...report })}\n`);
    if (report.exitCode) process.exitCode = 1;
    return report;
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(`Identity integrity check failed: ${error.message}\n`);
    process.exitCode = 1;
  });
}

module.exports = { main };
