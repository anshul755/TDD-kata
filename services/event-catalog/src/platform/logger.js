const pino = require('pino');

function createLogger(level = 'info') {
  return pino({ level, redact: ['req.headers.authorization', 'req.headers.x-service-token'] });
}

module.exports = { createLogger };
