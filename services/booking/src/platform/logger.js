const pino = require('pino');

function createLogger(config = {}) {
  return pino({
    level: config.logLevel || 'info',
    redact: { paths: ['authorization', 'password', 'password_hash'], censor: '[Redacted]' },
  });
}

module.exports = { createLogger };
