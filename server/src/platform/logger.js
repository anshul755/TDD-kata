const pino = require('pino');

const redactedPaths = [
  'authorization',
  'headers.authorization',
  'req.headers.authorization',
  'request.headers.authorization',
  'password',
  'body.password',
  'req.body.password',
  'request.body.password',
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
