const { createRelayLoop, publishBatch } = require('./outbox-relay');
const { createKafka, createProducer } = require('../../../platform/kafka');

function startOutboxRelay({ config, pool, logger, kafka, producer: injectedProducer }) {
  if (!config.kafkaBrokers && !injectedProducer) return { stop: async () => undefined };
  const producer = injectedProducer || createProducer(kafka || createKafka(config));
  const ownsProducer = !injectedProducer;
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
      if (ownsProducer) {
        await producer
          .disconnect()
          .catch((error) => logger?.warn?.({ error }, 'Kafka producer disconnect failed'));
      }
    },
  };
}

module.exports = { startOutboxRelay };
