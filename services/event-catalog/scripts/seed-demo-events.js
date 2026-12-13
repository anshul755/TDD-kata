const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });

const { buildContainer } = require('../src/container');
const { loadConfig } = require('../src/platform/config');
const { createPool } = require('../src/platform/db');
const { createLogger } = require('../src/platform/logger');
const { createRedis } = require('../src/platform/redis');
const { DEMO_EVENTS, assertSafeDemoSeed, seedDemoEvents } = require('./demo-events');

async function main() {
  const config = loadConfig();
  assertSafeDemoSeed({
    nodeEnv: process.env.NODE_ENV,
    confirmation: process.env.DEMO_SEED_CONFIRM,
    databaseUrl: config.databaseUrl,
    inventoryServiceUrl: config.inventoryServiceUrl,
    redisUrl: config.redisUrl,
  });

  const logger = createLogger(process.env.LOG_LEVEL || 'info');
  const pool = createPool({ databaseUrl: config.databaseUrl });
  const redis = config.redisUrl ? createRedis(config, logger) : null;
  const container = buildContainer({ config, logger, pool, redis });

  try {
    // Avoid initializing and compensating Inventory on a routine rerun.
    // The unique event_code constraint still handles concurrent creators.
    const { rows } = await pool.query(
      'SELECT event_code FROM events WHERE event_code = ANY($1::text[])',
      [DEMO_EVENTS.map((event) => event.eventCode)],
    );
    const result = await seedDemoEvents({
      clock: container.clock,
      existingCodes: new Set(rows.map((row) => row.event_code)),
      createEvent: (event, context) => container.useCases.createEvent.execute(event, context),
    });
    if (redis) {
      try {
        await redis.client.connect();
        await container.cacheInvalidator.invalidate();
      } catch {
        logger.warn('Catalog cache unavailable. Cached pages will expire normally.');
      }
    }
    logger.info(
      { created: result.created.length, skipped: result.skipped.length },
      'Demo event seed complete. Listings use sample inventory.',
    );
    return result;
  } finally {
    await Promise.all([pool.end(), redis?.close?.()]);
  }
}

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(`Demo event seed failed: ${error.message}\n`);
    process.exitCode = 1;
  });
}

module.exports = { main };
