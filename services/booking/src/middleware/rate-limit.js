const { createHash } = require('node:crypto');
const { ipKeyGenerator, rateLimit } = require('express-rate-limit');
const { RedisStore } = require('rate-limit-redis');

function noopLimiter(req, res, next) {
  return next();
}

function defaultStoreFactory(redis, prefix) {
  return new RedisStore({ prefix, sendCommand: (...args) => redis.command(...args) });
}

function userKey(userId) {
  return createHash('sha256').update(String(userId)).digest('hex');
}

function createRateLimiters({
  redis = null,
  config = {},
  logger,
  storeFactory = defaultStoreFactory,
} = {}) {
  if (!redis) return { bookingLimiter: noopLimiter, cancelLimiter: noopLimiter };
  const settings = config.rateLimits || {};

  function build(name, options) {
    return rateLimit({
      windowMs: options.windowMs,
      limit: options.limit,
      keyGenerator: (req) => userKey(req.auth?.userId || ipKeyGenerator(req.ip || 'unknown')),
      store: storeFactory(redis, `event-ticket:booking:${name}:`, options.windowMs),
      passOnStoreError: true,
      standardHeaders: false,
      legacyHeaders: false,
      handler(req, res) {
        logger?.warn?.({ requestId: req.id, limiter: name }, 'Request rate limited');
        return res.status(429).json({
          code: 'RATE_LIMITED',
          message: 'Too many requests. Please try again later.',
          requestId: req.id,
        });
      },
    });
  }

  return {
    bookingLimiter: build('booking', settings.booking || { limit: 30, windowMs: 60_000 }),
    cancelLimiter: build('cancel', settings.cancel || { limit: 30, windowMs: 60_000 }),
  };
}

module.exports = { createRateLimiters, noopLimiter };
