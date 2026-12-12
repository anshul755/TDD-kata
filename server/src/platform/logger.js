const pino = require('pino');

const redactedPaths = [
  'authorization',
  'headers.authorization',
  'req.headers.authorization',
  'request.headers.authorization',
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
];

function createLogger(config = {}, destination) {
  const options = {
    level: config.logLevel || 'info',
    redact: {
      paths: redactedPaths,
      censor: '[Redacted]',
    },
  };

  return destination ? pino(options, destination) : pino(options);
}

module.exports = { createLogger };
