const { createRelayLoop, publishBatch } = require('./outbox-relay');
const { createKafka, createProducer } = require('../../../platform/kafka');

function startOutboxRelay({ config, pool, logger }) {
  if (!config.kafkaBrokers) return { stop: async () => undefined };
  const producer = createProducer(createKafka(config));
  const relay = createRelayLoop({
    publishBatch: async () => {
      await producer.connect();
      return publishBatch({ pool, producer, logger });
    },
    logger,
  });
  relay.start();
  return {
    async stop() {
      await relay.stop();
      await producer.disconnect().catch((error) => logger?.warn?.({ error }, 'Kafka producer disconnect failed'));
    },
  };
}

module.exports = { startOutboxRelay };
