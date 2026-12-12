const { createHash } = require('node:crypto');
const { ipKeyGenerator, rateLimit } = require('express-rate-limit');
const { RedisStore } = require('rate-limit-redis');

function noopLimiter(req, res, next) {
  return next();
}

function defaultStoreFactory(redis, prefix) {
  return new RedisStore({
    prefix,
    sendCommand: (...args) => redis.command(...args),
  });
}

function hashed(value) {
  return createHash('sha256').update(String(value)).digest('hex');
}

function createRateLimiters({
  redis = null,
  config = {},
  logger,
  storeFactory = defaultStoreFactory,
} = {}) {
  if (!redis) {
    return { globalLimiter: noopLimiter, loginLimiter: noopLimiter };
  }

  function build({ name, settings, keyGenerator }) {
    return rateLimit({
      windowMs: settings.windowMs,
      limit: settings.limit,
      standardHeaders: false,
      legacyHeaders: false,
      passOnStoreError: true,
      keyGenerator,
      store: storeFactory(redis, `event-ticket:gateway:${name}:`, settings.windowMs),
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

  const rateLimits = config.rateLimits || {};
  return {
    globalLimiter: build({
      name: 'global',
      settings: rateLimits.global || { limit: 300, windowMs: 60_000 },
    }),
    loginLimiter: build({
      name: 'login',
      settings: rateLimits.login || { limit: 10, windowMs: 15 * 60_000 },
      keyGenerator: (req) => {
        const ip = ipKeyGenerator(req.ip || 'unknown');
        const email =
          typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
        return hashed(`${ip}:${email}`);
      },
    }),
  };
}

module.exports = { createRateLimiters, noopLimiter };
