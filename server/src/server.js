const http = require('node:http');
const { createApp } = require('./app');
const { loadConfig } = require('./platform/config');
const { createLogger } = require('./platform/logger');
const { createGatewayRouters } = require('./routes/gateway');
const { createRedis } = require('./platform/redis');
const { createRateLimiters } = require('./middleware/rate-limit');

function startServer({
  config,
  logger,
  redis = null,
  rateLimiters,
  readinessChecks = [],
  routers = [],
  processRef = process,
  shutdownTimeoutMs = 15_000,
  pool = null,
}) {
  const app = createApp({ config, logger, redis, rateLimiters, readinessChecks, routers, pool });
  const server = http.createServer(app);
  let shuttingDown = false;
  let timeout;

  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;

    logger.info({ signal }, 'API Gateway graceful shutdown started');
    timeout = setTimeout(() => {
      logger.error({ signal }, 'API Gateway graceful shutdown timed out');
      server.closeAllConnections?.();
      processRef.exit(1);
    }, shutdownTimeoutMs);
    timeout.unref?.();

    server.close(async (error) => {
      clearTimeout(timeout);
      if (error) {
        logger.error({ signal, error }, 'API Gateway failed to close cleanly');
        processRef.exit(1);
        return;
      }
      try {
        await pool?.end?.();
        await redis?.close?.();
        logger.info({ signal }, 'API Gateway stopped');
        processRef.exit(0);
      } catch (closeError) {
        logger.error(
          { signal, error: closeError },
          'API Gateway dependencies failed to close cleanly',
        );
        processRef.exit(1);
      }
    });
    server.closeIdleConnections?.();
  };

  processRef.on('SIGTERM', shutdown);
  processRef.on('SIGINT', shutdown);

  server.listen(config.port, () => {
    logger.info({ port: server.address().port }, 'API Gateway listening');
  });

  return { server, shutdown };
}

function bootstrap() {
  require('dotenv').config();
  const config = loadConfig();
  const logger = createLogger(config);
  const redis = config.redisUrl ? createRedis(config, logger) : null;
  const rateLimiters = createRateLimiters({ redis, config, logger });
  return startServer({
    config,
    logger,
    redis,
    rateLimiters,
    routers: createGatewayRouters(config, { rateLimiters }),
  });
}

if (require.main === module) {
  bootstrap();
}

module.exports = { bootstrap, startServer };
