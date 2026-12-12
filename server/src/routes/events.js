const express = require('express');
const { AppError } = require('../platform/errors');

function createEventCatalogRouter({ baseUrl, fetchImpl = fetch }) {
  const router = express.Router();
  router.post('/', async (req, res, next) => {
    try {
      const headers = { Accept: 'application/json', 'Content-Type': 'application/json' };
      if (req.get('authorization')) headers.Authorization = req.get('authorization');
      if (req.id) headers['X-Request-Id'] = req.id;
      const downstream = await fetchImpl(new URL('/api/events', baseUrl).toString(), {
        method: 'POST',
        headers,
        body: JSON.stringify(req.body),
      });
      const payload = await downstream.json().catch(() => null);
      if (payload === null) {
        return next(new AppError('SERVICE_UNAVAILABLE', 'Event Catalog returned an invalid response.', 503));
      }
      return res.status(downstream.status).json(payload);
    } catch {
      return next(new AppError('SERVICE_UNAVAILABLE', 'Event Catalog service is unavailable.', 503));
    }
  });
  return router;
}

module.exports = { createEventCatalogRouter };
