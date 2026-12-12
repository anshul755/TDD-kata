const Redis = require('ioredis');

function createRedis(config, logger = { warn: () => undefined }, RedisConstructor = Redis) {
  const client = new RedisConstructor(config.redisUrl, {
    connectTimeout: config.redisConnectTimeoutMs || 200,
    commandTimeout: config.redisCommandTimeoutMs || 200,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    lazyConnect: true,
    retryStrategy: (attempt) => Math.min(200, attempt * 50),
  });
  let errorCount = 0;

  function recordError(command, error) {
    errorCount += 1;
    logger.warn(
      { command, error: error?.message || String(error) },
      'Redis command failed; continuing without Redis',
    );
  }

  client.on('error', (error) => recordError('connection', error));

  async function command(...args) {
    try {
      return await client.call(...args);
    } catch (error) {
      recordError(String(args[0] || 'unknown').toLowerCase(), error);
      throw error;
    }
  }

  const redisSafe = {
    async get(key) {
      try {
        return await command('GET', key);
      } catch {
        return null;
      }
    },
    async set(key, value, ttlSeconds) {
      const args = ['SET', key, value];
      if (Number.isFinite(ttlSeconds) && ttlSeconds > 0)
        args.push('EX', String(Math.floor(ttlSeconds)));
      try {
        return await command(...args);
      } catch {
        return null;
      }
    },
    async incr(key) {
      try {
        return await command('INCR', key);
      } catch {
        return null;
      }
    },
  };

  return {
    client,
    command,
    redisSafe,
    getErrorCount: () => errorCount,
    async check() {
      return client.ping();
    },
    async close() {
      try {
        await client.quit();
      } catch {
        client.disconnect();
      }
    },
  };
}

module.exports = { createRedis };
