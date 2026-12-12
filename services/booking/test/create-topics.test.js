const { describe, expect, it } = require('@jest/globals');
const { createTopics } = require('../../../scripts/create-topics');
const { TOPICS } = require('../src/modules/messaging/topics');

describe('Kafka topic bootstrap', () => {
  it('creates all public and DLQ topics idempotently with three partitions and one replica', async () => {
    const admin = { createTopics: jest.fn(async () => true) };
    const kafka = { admin: () => admin };

    await createTopics(kafka);

    expect(admin.createTopics).toHaveBeenCalledWith({
      waitForLeaders: true,
      topics: Object.values(TOPICS).map((topic) => ({ topic, numPartitions: 3, replicationFactor: 1 })),
    });
  });
});
