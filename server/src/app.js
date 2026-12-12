const cors = require('cors');
const express = require('express');
const helmet = require('helmet');
const pinoHttp = require('pino-http');
const { errorHandler } = require('./middleware/error-handler');
const { notFound } = require('./middleware/not-found');
const { requestId } = require('./middleware/request-id');
const { createHealthRouter } = require('./routes/health');

function mountRouter(app, entry) {
  if (entry && entry.router) {
    app.use(entry.path || '/', entry.router);
    return;
  }

  app.use(entry);
}

function createApp({ config, logger, readinessChecks = [], routers = [] }) {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigins }));
  app.use(express.json({ limit: '100kb' }));
  app.use(requestId);
  app.use(pinoHttp({ logger, genReqId: (req) => req.id }));
  app.use('/health', createHealthRouter(readinessChecks));

  routers.forEach((entry) => mountRouter(app, entry));

  app.use(notFound);
  app.use(errorHandler(logger));

  return app;
}

module.exports = { createApp };
