const express = require('express');
const helmet = require('helmet');
const pinoHttp = require('pino-http');
const { createHealthRouter } = require('./routes/health');

function createApp({ logger, readinessChecks = [] }) {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(express.json({ limit: '100kb' }));
  if (logger) app.use(pinoHttp({ logger }));
  app.use('/health', createHealthRouter(readinessChecks));

  return app;
}

module.exports = { createApp };
