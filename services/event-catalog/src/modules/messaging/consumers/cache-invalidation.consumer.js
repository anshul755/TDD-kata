const { createConsumerRunner } = require('../infrastructure/consumer-runner');

const EVENT_TOPIC = 'event.events.v1';
const INVALIDATING_EVENT_TYPES = new Set(['EventCreated', 'EventUpdated', 'EventDeleted']);

function createCacheInvalidationConsumer({
  kafka,
  pool,
  producer,
  redisSafe,
  logger,
  runnerFactory = createConsumerRunner,
  ...runnerOptions
}) {
  return runnerFactory({
    kafka,
    pool,
    producer,
    name: 'event-catalog-cache-invalidation',
    groupId: 'event-catalog-cache-invalidation-v1',
    topics: [EVENT_TOPIC],
    logger,
    ...runnerOptions,
    handler: async (envelope) => {
      if (INVALIDATING_EVENT_TYPES.has(envelope.eventType)) {
        await redisSafe?.incr('catalog:version');
      }
    },
  });
}

module.exports = { createCacheInvalidationConsumer, EVENT_TOPIC, INVALIDATING_EVENT_TYPES };
