function parseBrokers(value) {
  const brokers = (Array.isArray(value) ? value : String(value || '').split(','))
    .map((broker) => broker.trim())
    .filter(Boolean);
  if (brokers.length === 0) throw new Error('KAFKA_BROKERS must contain at least one broker address.');
  return brokers;
}

function createKafka(config, KafkaConstructor) {
  const KafkaClass = KafkaConstructor || require('kafkajs').Kafka;
  return new KafkaClass({
    clientId: 'event-ticket',
    brokers: parseBrokers(config.kafkaBrokers || config.KAFKA_BROKERS),
    retry: { initialRetryTime: 100, retries: 8 },
  });
}

function createProducer(kafka) {
  return kafka.producer({ idempotent: true, maxInFlightRequests: 1 });
}

module.exports = { createKafka, createProducer, parseBrokers };
