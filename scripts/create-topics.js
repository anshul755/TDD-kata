const { TOPICS } = require('../packages/event-contracts/topics');

async function createTopics(kafka) {
  const admin = kafka.admin();
  if (admin.connect) await admin.connect();
  try {
    return await admin.createTopics({
      waitForLeaders: true,
      topics: Object.values(TOPICS).map((topic) => ({
        topic,
        numPartitions: 3,
        replicationFactor: 1,
      })),
    });
  } finally {
    if (admin.disconnect) await admin.disconnect();
  }
}

async function main() {
  const { Kafka } = require('kafkajs');
  const brokers = String(process.env.KAFKA_BROKERS || '')
    .split(',')
    .map((broker) => broker.trim())
    .filter(Boolean);
  if (!brokers.length) throw new Error('KAFKA_BROKERS must contain at least one broker address.');
  const kafka = new Kafka({
    clientId: 'event-ticket-topic-bootstrap',
    brokers,
    retry: { initialRetryTime: 100, retries: 8 },
  });
  await createTopics(kafka);
}

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(`Kafka topic bootstrap failed: ${error.message}\n`);
    process.exitCode = 1;
  });
}

module.exports = { createTopics };
