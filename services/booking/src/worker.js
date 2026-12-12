const http = require('node:http');
const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });
const { startOutboxRelay } = require('./modules/messaging/infrastructure/start-outbox-relay');
const outboxRepository = require('./modules/messaging/infrastructure/outbox.repository');
const { createAuditLogConsumer } = require('./modules/messaging/consumers/audit-log.consumer');
const { systemClock } = require('./platform/clock');
const { createPool } = require('./platform/db');
const { loadWorkerConfig } = require('./platform/config');
const { createKafka, createProducer } = require('./platform/kafka');
const { createLogger } = require('./platform/logger');

const BACKLOG_INTERVAL_MS = 30_000;

function sendJson(response, statusCode, body) {
  response.writeHead(statusCode, { 'content-type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(body));
}

function createWorker({
  config,
  pool,
  logger,
  kafka,
  producer,
  clock = systemClock,
  startRelay = startOutboxRelay,
  createAuditConsumer = createAuditLogConsumer,
  getBacklogStats = outboxRepository.getBacklogStats,
  setIntervalFn = setInterval,
  clearIntervalFn = clearInterval,
  httpServerFactory = http.createServer,
  backlogIntervalMs = BACKLOG_INTERVAL_MS,
}) {
  let relay;
  let auditConsumer;
  let server;
  let backlogTimer;
  let started = false;
  let stopping = false;

  async function recordBacklog() {
    try {
      const stats = await getBacklogStats(pool);
      const oldestAgeMs = stats.oldestUnpublishedAt
        ? Math.max(0, clock.now().getTime() - new Date(stats.oldestUnpublishedAt).getTime())
        : null;
      logger.info(
        {
          backlogSize: stats.backlogSize,
          oldestAgeMs,
          oldestUnpublishedAt: stats.oldestUnpublishedAt,
        },
        'Booking outbox backlog',
      );
    } catch (error) {
      logger.error({ error }, 'Unable to read Booking outbox backlog');
    }
  }

  async function handleHealthRequest(request, response) {
    if (request.url === '/health/live') return sendJson(response, 200, { status: 'ok' });
    if (request.url !== '/health/ready') return sendJson(response, 404, { status: 'not_found' });
    try {
      await pool.query('SELECT 1');
      return sendJson(response, 200, { status: 'ok', checks: { postgres: 'ok' } });
    } catch {
      return sendJson(response, 503, {
        status: 'unavailable',
        checks: { postgres: 'unavailable' },
      });
    }
  }

  async function start() {
    if (started) return;
    if (!config.kafkaBrokers)
      throw new Error('KAFKA_BROKERS is required to start the Booking worker.');
    if (typeof producer.connect === 'function') await producer.connect();
    relay = startRelay({ config, pool, logger, kafka, producer });
    auditConsumer = createAuditConsumer({
      kafka,
      pool,
      producer,
      logger,
      manageProducerLifecycle: false,
    });
    await auditConsumer.start();
    await recordBacklog();
    backlogTimer = setIntervalFn(recordBacklog, backlogIntervalMs);
    server = httpServerFactory((request, response) => {
      void handleHealthRequest(request, response);
    });
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(config.workerHealthPort, '0.0.0.0', () => {
        server.removeListener('error', reject);
        resolve();
      });
    });
    started = true;
    logger.info({ port: server.address().port }, 'Booking worker ready');
  }

  async function stop() {
    if (stopping) return;
    stopping = true;
    if (backlogTimer !== undefined) clearIntervalFn(backlogTimer);
    const shutdownErrors = [];
    const runShutdownStep = async (operation) => {
      try {
        await operation();
      } catch (error) {
        shutdownErrors.push(error);
        logger.error({ error }, 'Booking worker shutdown step failed');
      }
    };
    if (server?.listening) {
      await runShutdownStep(() => new Promise((resolve) => server.close(() => resolve())));
    }
    if (relay) await runShutdownStep(() => relay.stop());
    if (auditConsumer) await runShutdownStep(() => auditConsumer.stop());
    if (typeof producer.disconnect === 'function')
      await runShutdownStep(() => producer.disconnect());
    await runShutdownStep(() => pool.end());
    started = false;
    if (shutdownErrors.length)
      throw new AggregateError(shutdownErrors, 'Booking worker shutdown was incomplete.');
  }

  return {
    start,
    stop,
    address: () => server?.address(),
    get server() {
      return server;
    },
    get intervalMs() {
      return backlogIntervalMs;
    },
  };
}

async function startWorker({ env = process.env } = {}) {
  const config = loadWorkerConfig(env);
  const logger = createLogger(config);
  const pool = createPool({ databaseUrl: config.databaseUrl, poolMax: 20 });
  const kafka = createKafka(config);
  const producer = createProducer(kafka);
  const worker = createWorker({ config, pool, logger, kafka, producer });
  try {
    await worker.start();
  } catch (error) {
    await worker.stop().catch((shutdownError) => {
      logger.error({ shutdownError }, 'Booking worker cleanup after startup failure failed');
    });
    throw error;
  }

  let shuttingDown = false;
  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Booking worker shutdown started');
    const hardTimeout = setTimeout(() => {
      logger.error({ signal }, 'Booking worker shutdown exceeded 15 seconds');
      worker.server?.closeAllConnections?.();
      process.exit(1);
    }, 15_000);
    hardTimeout.unref?.();
    worker
      .stop()
      .then(() => {
        clearTimeout(hardTimeout);
        process.exit(0);
      })
      .catch((error) => {
        clearTimeout(hardTimeout);
        logger.error({ signal, error }, 'Booking worker shutdown failed');
        process.exit(1);
      });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
  return { worker, shutdown };
}

if (require.main === module) {
  startWorker().catch((error) => {
    process.stderr.write(`Booking worker failed to start: ${error.message}\n`);
    process.exitCode = 1;
  });
}

module.exports = { BACKLOG_INTERVAL_MS, createWorker, startWorker };
