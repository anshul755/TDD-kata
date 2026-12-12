const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });
const { createApp } = require('./app');
const { loadConfig } = require('./platform/config');
const { createPool } = require('./platform/db');
const { buildContainer } = require('./container');
const { startOutboxRelay } = require('./modules/messaging/infrastructure/start-outbox-relay');
const { createAuditLogConsumer } = require('./modules/messaging/consumers/audit-log.consumer');
const { createKafka, createProducer } = require('./platform/kafka');

const config = loadConfig();
const pool = createPool({ databaseUrl: config.databaseUrl, poolMax: 30 });
const container = buildContainer({ config, pool });
const relay = config.kafkaBrokers
  ? startOutboxRelay({ pool, config, logger: container.logger })
  : null;
let auditLogConsumer = null;
if (config.kafkaBrokers) {
  const kafka = createKafka(config);
  auditLogConsumer = createAuditLogConsumer({
    kafka,
    pool,
    producer: createProducer(kafka),
    logger: container.logger,
  });
  auditLogConsumer.start().catch((error) => {
    container.logger.error({ error }, 'Booking audit-log consumer failed to start');
  });
}
const server = createApp(container).listen(config.port);

function shutdown() {
  server.close(async () => {
    if (auditLogConsumer) await auditLogConsumer.stop();
    if (relay) await relay.stop();
    await pool.end();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
