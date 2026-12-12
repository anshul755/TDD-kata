const { Kafka, logLevel } = require('kafkajs');

function createKafka(config) {
  const brokers = Array.isArray(config.kafkaBrokers)
    ? config.kafkaBrokers
    : String(config.kafkaBrokers || '')
        .split(',')
        .map((broker) => broker.trim())
        .filter(Boolean);
  if (brokers.length === 0)
    throw new Error('KAFKA_BROKERS is required for the Event Catalog worker.');
  return new Kafka({
    clientId: 'event-catalog',
    brokers,
    logLevel: logLevel.NOTHING,
    retry: { initialRetryTime: 100, retries: 8 },
  });
}

function createProducer(kafka) {
  return kafka.producer({ idempotent: true, maxInFlightRequests: 1 });
}

module.exports = { createKafka, createProducer };
