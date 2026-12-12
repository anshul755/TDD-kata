const pino = require('pino');

function createLogger(level = 'info', destination) {
  const options = {
    level,
    redact: {
      paths: [
        'authorization',
        'headers.authorization',
        'req.headers.authorization',
        'req.headers.x-service-token',
        'password',
        'passwordHash',
        'password_hash',
        'body.password',
        'body.passwordHash',
        'body.password_hash',
        'req.body.password',
        'req.body.passwordHash',
        'req.body.password_hash',
      ],
      censor: '[Redacted]',
    },
  };
  return destination ? pino(options, destination) : pino(options);
}

module.exports = { createLogger };
