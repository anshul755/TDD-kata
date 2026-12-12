const { performance } = require('node:perf_hooks');
const { timingSafeEqual } = require('node:crypto');
const client = require('prom-client');

function sameToken(received, expected) {
  if (typeof received !== 'string' || typeof expected !== 'string') return false;
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function routeLabel(req) {
  if (!req.route?.path) return 'unmatched';
  return `${req.baseUrl || ''}${req.route.path}` || '/';
}

function createMetrics({ pool, redis, getOutboxBacklog, logger } = {}) {
  const registry = new client.Registry();
  const requestDuration = new client.Histogram({
    name: 'api_http_request_duration_seconds',
    help: 'API request duration in seconds by route and status.',
    labelNames: ['method', 'route', 'status'],
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 15],
    registers: [registry],
  });
  const serverErrors = new client.Counter({
    name: 'api_http_5xx_total',
    help: 'API responses with HTTP status 5xx.',
    labelNames: ['method', 'route', 'status'],
    registers: [registry],
  });
  const bookingsConfirmed = new client.Counter({
    name: 'api_bookings_confirmed_total',
    help: 'Booking confirmations observed at the API Gateway.',
    registers: [registry],
  });
  const bookingsCancelled = new client.Counter({
    name: 'api_bookings_cancelled_total',
    help: 'Booking cancellations observed at the API Gateway.',
    registers: [registry],
  });
  const insufficientSeats = new client.Counter({
    name: 'api_insufficient_seats_conflicts_total',
    help: 'Insufficient seat conflicts observed at the API Gateway.',
    registers: [registry],
  });
  const poolTotal = new client.Gauge({
    name: 'api_db_pool_total',
    help: 'Total connections in this process database pool, if present.',
    registers: [registry],
    collect() {
      this.set(pool?.totalCount || 0);
    },
  });
  const poolIdle = new client.Gauge({
    name: 'api_db_pool_idle',
    help: 'Idle connections in this process database pool, if present.',
    registers: [registry],
    collect() {
      this.set(pool?.idleCount || 0);
    },
  });
  const poolWaiting = new client.Gauge({
    name: 'api_db_pool_waiting',
    help: 'Requests waiting for this process database pool, if present.',
    registers: [registry],
    collect() {
      this.set(pool?.waitingCount || 0);
    },
  });
  let observedRedisErrors = 0;
  const redisErrors = new client.Counter({
    name: 'api_redis_errors_total',
    help: 'Redis errors observed by this process.',
    registers: [registry],
    collect() {
      const currentCount = redis?.getErrorCount?.() || 0;
      if (currentCount > observedRedisErrors) this.inc(currentCount - observedRedisErrors);
      observedRedisErrors = Math.max(observedRedisErrors, currentCount);
    },
  });
  if (getOutboxBacklog) {
    new client.Gauge({
      name: 'api_outbox_backlog',
      help: 'Unpublished outbox rows owned by this process service.',
      registers: [registry],
      async collect() {
        try {
          this.set(await getOutboxBacklog());
        } catch (error) {
          logger?.warn?.({ error: error.message }, 'Unable to collect outbox backlog metric');
        }
      },
    });
  }

  function observe(req, res, next) {
    const startedAt = performance.now();
    let responseBody;
    const originalJson = res.json.bind(res);
    res.json = (body) => {
      responseBody = body;
      return originalJson(body);
    };
    res.once('finish', () => {
      const labels = { method: req.method, route: routeLabel(req), status: String(res.statusCode) };
      requestDuration.observe(labels, (performance.now() - startedAt) / 1000);
      if (res.statusCode >= 500) serverErrors.inc(labels);
      if (
        req.method === 'POST' &&
        /\/api\/events\/[^/]+\/book$/.test(req.originalUrl) &&
        res.statusCode === 201 &&
        res.get('Idempotent-Replayed') !== 'true'
      ) {
        bookingsConfirmed.inc();
      }
      if (
        req.method === 'POST' &&
        /\/api\/bookings\/[^/]+\/cancel$/.test(req.originalUrl) &&
        res.statusCode === 200
      ) {
        bookingsCancelled.inc();
      }
      if (responseBody?.code === 'INSUFFICIENT_SEATS') insufficientSeats.inc();
    });
    next();
  }

  function router(metricsToken) {
    const express = require('express');
    const routes = express.Router();
    routes.get('/', async (req, res) => {
      if (metricsToken) {
        const supplied = req.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
        if (!sameToken(supplied, metricsToken)) {
          return res.status(401).json({
            code: 'UNAUTHENTICATED',
            message: 'A valid metrics bearer token is required.',
            requestId: req.id,
          });
        }
      }
      res.set('Content-Type', registry.contentType);
      return res.status(200).send(await registry.metrics());
    });
    return routes;
  }

  return {
    registry,
    middleware: observe,
    router,
    bookingsConfirmed,
    bookingsCancelled,
    insufficientSeats,
    requestDuration,
    serverErrors,
    poolTotal,
    poolIdle,
    poolWaiting,
    redisErrors,
  };
}

module.exports = { createMetrics, routeLabel, sameToken };
