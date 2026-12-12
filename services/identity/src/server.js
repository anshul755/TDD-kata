const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });

const { createApp } = require('./app');
const { buildContainer } = require('./container');
const { createPool } = require('./platform/db');
const { systemClock } = require('./platform/clock');
const { createLogger } = require('./platform/logger');

function startIdentityService() {
  const config = {
    port: Number(process.env.IDENTITY_PORT || 4101),
    databaseUrl: process.env.IDENTITY_DATABASE_URL || process.env.DATABASE_URL,
    logLevel: process.env.LOG_LEVEL || 'info',
    jwtSecret: process.env.JWT_SECRET,
    jwtIssuer: process.env.JWT_ISSUER,
    jwtAudience: process.env.JWT_AUDIENCE,
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '30m',
  };
  const logger = createLogger(config);
  const pool = createPool(config);
  const container = buildContainer({ config, logger, pool, clock: systemClock });
  const app = createApp(container);
  const server = app.listen(config.port, () => {
    logger.info({ port: config.port }, 'Identity service listening');
  });
  let shuttingDown = false;

  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Identity service shutdown started');

    const timeout = setTimeout(() => {
      logger.error({ signal }, 'Identity service shutdown timed out');
      server.closeAllConnections?.();
      process.exit(1);
    }, 10_000);
    timeout.unref?.();

    server.close(async (error) => {
      clearTimeout(timeout);
      if (error) {
        process.exitCode = 1;
        logger.error({ signal }, 'Identity service HTTP server failed to close');
      }
      await pool.end();
    });
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
  return { server, container, shutdown };
}

if (require.main === module) {
  startIdentityService();
}

module.exports = { startIdentityService };
