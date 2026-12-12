const http = require('node:http');
const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });
const {
  createCacheInvalidationConsumer,
} = require('./modules/messaging/consumers/cache-invalidation.consumer');
const { createPool } = require('./platform/db');
const { loadConfig } = require('./platform/config');
const { createKafka, createProducer } = require('./platform/kafka');
const { createLogger } = require('./platform/logger');
const { createRedis } = require('./platform/redis');

function healthResponse(response, status, body) {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(body));
}

function createWorker({
  config,
  pool,
  logger,
  kafka,
  producer,
  redis = null,
  consumerFactory = createCacheInvalidationConsumer,
  httpServerFactory = http.createServer,
}) {
  const consumer = consumerFactory({
    kafka,
    pool,
    producer,
    redisSafe: redis?.redisSafe,
    logger,
    manageProducerLifecycle: false,
  });
  let server;
  let started = false;
  let stopping = false;

  async function start() {
    if (started) return;
    if (!config.kafkaBrokers?.length) {
      throw new Error('KAFKA_BROKERS is required to start the Event Catalog worker.');
    }
    await producer.connect();
    await consumer.start();
    server = httpServerFactory((request, response) => {
      if (request.url === '/health/live') return healthResponse(response, 200, { status: 'ok' });
      if (request.url !== '/health/ready')
        return healthResponse(response, 404, { status: 'not_found' });
      void pool.query('SELECT 1').then(
        () =>
          healthResponse(response, 200, { status: 'ok', checks: { postgres: 'ok', kafka: 'ok' } }),
        () =>
          healthResponse(response, 503, {
            status: 'unavailable',
            checks: { postgres: 'unavailable' },
          }),
      );
    });
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(config.workerHealthPort, '0.0.0.0', () => {
        server.removeListener('error', reject);
        resolve();
      });
    });
    started = true;
    logger.info({ port: server.address().port }, 'Event Catalog cache worker ready');
  }

  async function stop() {
    if (stopping) return;
    stopping = true;
    const failures = [];
    const run = async (operation) => {
      try {
        await operation();
      } catch (error) {
        failures.push(error);
      }
    };
    if (server?.listening) await run(() => new Promise((resolve) => server.close(resolve)));
    await run(() => consumer.stop());
    await run(() => producer.disconnect());
    if (redis) await run(() => redis.close());
    await run(() => pool.end());
    started = false;
    if (failures.length)
      throw new AggregateError(failures, 'Event Catalog worker shutdown was incomplete.');
  }

  return {
    start,
    stop,
    get server() {
      return server;
    },
  };
}

async function startWorker({ env = process.env, processRef = process } = {}) {
  const config = loadConfig(env);
  if (!config.kafkaBrokers.length)
    throw new Error('KAFKA_BROKERS is required to start the Event Catalog worker.');
  const logger = createLogger(env.LOG_LEVEL || 'info');
  const pool = createPool({ databaseUrl: config.databaseUrl, poolMax: 10 });
  const redis = config.redisUrl ? createRedis(config, logger) : null;
  const kafka = createKafka(config);
  const producer = createProducer(kafka);
  const worker = createWorker({ config, pool, logger, kafka, producer, redis });
  try {
    await worker.start();
  } catch (error) {
    await worker
      .stop()
      .catch((shutdownError) => logger.error({ shutdownError }, 'Worker startup cleanup failed'));
    throw error;
  }

  let shuttingDown = false;
  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Event Catalog worker shutdown started');
    const timeout = setTimeout(() => processRef.exit(1), 15_000);
    timeout.unref?.();
    worker
      .stop()
      .then(() => {
        clearTimeout(timeout);
        processRef.exit(0);
      })
      .catch((error) => {
        clearTimeout(timeout);
        logger.error({ signal, error }, 'Event Catalog worker shutdown failed');
        processRef.exit(1);
      });
  };
  processRef.on('SIGTERM', shutdown);
  processRef.on('SIGINT', shutdown);
  return { worker, shutdown };
}

if (require.main === module) {
  startWorker().catch((error) => {
    process.stderr.write(`Event Catalog worker failed to start: ${error.message}\n`);
    process.exitCode = 1;
  });
}

module.exports = { createWorker, startWorker };
