const pino = require('pino');

function createLogger(config = {}, destination) {
  const options = {
    level: config.logLevel || 'info',
    redact: {
      paths: [
        'authorization',
        'req.headers.authorization',
        'req.headers.cookie',
        'req.headers["x-session-id"]',
        'res.headers["x-session-id"]',
        'password',
        'passwordHash',
        'password_hash',
        'body.password',
        'body.passwordHash',
        'body.password_hash',
        'req.body.password',
        'req.body.passwordHash',
        'req.body.password_hash',
        'request.body.password',
        'request.body.passwordHash',
        'request.body.password_hash',
      ],
      censor: '[Redacted]',
    },
  };
  return destination ? pino(options, destination) : pino(options);
}

module.exports = { createLogger };
