const express = require('express');
const helmet = require('helmet');
const pinoHttp = require('pino-http');
const { createHealthRouter } = require('./routes/health');
const { requestId } = require('./middleware/request-id');
const { errorHandler } = require('./middleware/error-handler');

function createApp(container = {}) {
  const app = express();
  const { logger, routers = {}, pool } = container;
  const readinessChecks = container.readinessChecks || (pool ? [{
    name: 'postgres',
    required: true,
    check: () => pool.query('SELECT 1'),
  }] : []);

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(requestId);
  if (logger) app.use(pinoHttp({ logger }));
  app.use(express.json({ limit: '100kb' }));
  if (routers.auth) app.use('/api/auth', routers.auth);
  app.use('/health', createHealthRouter(readinessChecks));
  app.use((req, res) => {
    res.status(404).json({
      code: 'NOT_FOUND',
      message: 'The requested resource was not found.',
      requestId: req.id,
    });
  });
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
