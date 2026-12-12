const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });
const { createApp } = require('./app');
const { loadConfig } = require('./platform/config');
const { createPool } = require('./platform/db');
const { buildContainer } = require('./container');
const { createRedis } = require('./platform/redis');
const { createLogger } = require('./platform/logger');

const config = loadConfig();
const pool = createPool({ databaseUrl: config.databaseUrl, poolMax: 30 });
const logger = createLogger(config);
const redis = config.redisUrl ? createRedis(config, logger) : null;
const container = buildContainer({ config, pool, redis, logger });
const server = createApp(container).listen(config.port);

function shutdown() {
  server.close(async () => {
    await pool.end();
    await redis?.close?.();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
