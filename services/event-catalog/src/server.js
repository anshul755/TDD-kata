const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });
const { buildContainer } = require('./container');
const { createApp } = require('./app');
const { loadConfig } = require('./platform/config');
const { createPool } = require('./platform/db');
const { createLogger } = require('./platform/logger');
const { createRedis } = require('./platform/redis');

const config = loadConfig();
const pool = createPool({ databaseUrl: config.databaseUrl });
const logger = createLogger(process.env.LOG_LEVEL || 'info');
const redis = config.redisUrl ? createRedis(config, logger) : null;
const container = buildContainer({ config, logger, pool, redis });
const server = createApp(container).listen(config.port);

async function shutdown() {
  server.close(async () => {
    await pool.end();
    await redis?.close?.();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
