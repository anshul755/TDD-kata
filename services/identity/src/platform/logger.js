const pino = require('pino');

function createLogger(config = {}) {
  return pino({
    level: config.logLevel || 'info',
    redact: {
      paths: [
        'authorization',
        'req.headers.authorization',
        'password',
        'password_hash',
        'req.body.password',
      ],
      censor: '[Redacted]',
    },
  });
}

module.exports = { createLogger };
