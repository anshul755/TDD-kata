const cors = require('cors');
const express = require('express');
const helmet = require('helmet');
const pinoHttp = require('pino-http');
const { errorHandler } = require('./middleware/error-handler');
const { notFound } = require('./middleware/not-found');
const { requestId } = require('./middleware/request-id');
const { createHealthRouter } = require('./routes/health');
const { createRateLimiters } = require('./middleware/rate-limit');
const { requestTimeout } = require('./middleware/request-timeout');
const { createMetrics } = require('./platform/metrics');

function mountRouter(app, entry) {
  if (entry && entry.router) {
    app.use(entry.path || '/', entry.router);
    return;
  }

  app.use(entry);
}

function createApp({
  config,
  logger,
  redis = null,
  rateLimiters,
  readinessChecks = [],
  routers = [],
  pool = null,
  kafka = null,
  getOutboxBacklog,
}) {
  const app = express();
  const limits = rateLimiters || createRateLimiters({ redis, config, logger });
  const checks = readinessChecks.map((check) => {
    if (check.name === 'postgres') return { ...check, required: true };
    if (check.name === 'redis' || check.name === 'kafka') return { ...check, required: false };
    return check;
  });
  if (pool && !checks.some(({ name }) => name === 'postgres')) {
    checks.push({ name: 'postgres', required: true, check: () => pool.query('SELECT 1') });
  }
  if (redis && !checks.some(({ name }) => name === 'redis')) {
    checks.push({ name: 'redis', required: false, check: () => redis.check() });
  }
  if (kafka && !checks.some(({ name }) => name === 'kafka')) {
    checks.push({
      name: 'kafka',
      required: false,
      check: () => (typeof kafka.check === 'function' ? kafka.check() : false),
    });
  }
  const metrics = createMetrics({ pool, redis, getOutboxBacklog, logger });

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigins, credentials: true }));
  app.use(requestId);
  app.use(express.json({ limit: '100kb' }));
  app.use(pinoHttp({ logger, genReqId: (req) => req.id }));
  app.use(requestTimeout(config.requestTimeoutMs || 15_000));
  app.use(metrics.middleware);
  app.use('/api', limits.globalLimiter);
  app.use('/health', createHealthRouter(checks, { timeoutMs: config.readinessTimeoutMs || 2_000 }));
  app.use('/internal/metrics', metrics.router(config.metricsToken));

  routers.forEach((entry) => mountRouter(app, entry));

  app.use(notFound);
  app.use(errorHandler(logger));
  app.locals.metrics = metrics;

  return app;
}

module.exports = { createApp };
