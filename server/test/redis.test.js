const { EventEmitter } = require('node:events');
const { describe, expect, it } = require('@jest/globals');
const { createRedis } = require('../src/platform/redis');

describe('Gateway Redis client', () => {
  it('uses short timeouts, bounded retries, and lazy connection', () => {
    class FakeRedis extends EventEmitter {
      constructor(url, options) {
        super();
        this.options = options;
      }
    }
    const redis = createRedis(
      { redisUrl: 'redis://localhost:6379' },
      { warn: jest.fn() },
      FakeRedis,
    );

    expect(redis.client.options).toMatchObject({
      connectTimeout: 200,
      commandTimeout: 200,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      lazyConnect: true,
    });
  });

  it('safe get, set, and incr return null and count errors when Redis is unreachable', async () => {
    class FailingRedis extends EventEmitter {
      constructor() {
        super();
      }
      async call() {
        throw new Error('Redis unavailable');
      }
    }
    const logger = { warn: jest.fn() };
    const redis = createRedis({ redisUrl: 'redis://localhost:6379' }, logger, FailingRedis);

    expect(await redis.redisSafe.get('key')).toBeNull();
    expect(await redis.redisSafe.set('key', 'value')).toBeNull();
    expect(await redis.redisSafe.incr('key')).toBeNull();
    expect(redis.getErrorCount()).toBe(3);
    expect(logger.warn).toHaveBeenCalledTimes(3);
  });
});
