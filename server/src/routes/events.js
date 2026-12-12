const express = require('express');
const { AppError } = require('../platform/errors');

function createEventCatalogRouter({ baseUrl, inventoryBaseUrl, bookingBaseUrl = 'http://localhost:4104', fetchImpl = fetch }) {
  const router = express.Router();
  async function relay(req, res, next, method, eventId, catalogPath) {
    try {
      const headers = { Accept: 'application/json', 'Content-Type': 'application/json' };
      if (req.get('authorization')) headers.Authorization = req.get('authorization');
      if (req.id) headers['X-Request-Id'] = req.id;
      let path = catalogPath || (eventId ? `/api/events/${encodeURIComponent(eventId)}` : '/api/events');
      if (method === 'GET' && req.originalUrl.includes('?')) {
        path += req.originalUrl.slice(req.originalUrl.indexOf('?'));
      }
      const downstream = await fetchImpl(new URL(path, baseUrl).toString(), {
        method,
        headers,
        ...(['GET', 'DELETE'].includes(method) ? {} : { body: JSON.stringify(req.body) }),
      });
      if (downstream.status === 204) return res.status(204).end();
      const payload = await downstream.json().catch(() => null);
      if (payload === null) {
        return next(new AppError('SERVICE_UNAVAILABLE', 'Event Catalog returned an invalid response.', 503));
      }
      return res.status(downstream.status).json(payload);
    } catch {
      return next(new AppError('SERVICE_UNAVAILABLE', 'Event Catalog service is unavailable.', 503));
    }
  }
  router.post('/', (req, res, next) => relay(req, res, next, 'POST'));
  router.post('/:id/book', async (req, res, next) => {
    try {
      const headers = { Accept: 'application/json', 'Content-Type': 'application/json' };
      if (req.get('authorization')) headers.Authorization = req.get('authorization');
      if (req.get('idempotency-key')) headers['Idempotency-Key'] = req.get('idempotency-key');
      if (req.id) headers['X-Request-Id'] = req.id;
      const downstream = await fetchImpl(
        new URL(`/api/events/${encodeURIComponent(req.params.id)}/book`, bookingBaseUrl).toString(),
        { method: 'POST', headers, body: JSON.stringify(req.body) },
      );
      const replayHeader = downstream.headers.get('idempotent-replayed');
      if (replayHeader) res.set('Idempotent-Replayed', replayHeader);
      const payload = await downstream.json().catch(() => null);
      if (payload === null) return next(new AppError('SERVICE_UNAVAILABLE', 'Booking returned an invalid response.', 503));
      return res.status(downstream.status).json(payload);
    } catch {
      return next(new AppError('SERVICE_UNAVAILABLE', 'Booking service is unavailable.', 503));
    }
  });
  router.post('/:id/add-seats', async (req, res, next) => {
    try {
      const headers = { Accept: 'application/json', 'Content-Type': 'application/json' };
      if (req.get('authorization')) headers.Authorization = req.get('authorization');
      if (req.id) headers['X-Request-Id'] = req.id;
      const downstream = await fetchImpl(
        new URL(`/api/events/${encodeURIComponent(req.params.id)}/add-seats`, inventoryBaseUrl).toString(),
        { method: 'POST', headers, body: JSON.stringify(req.body) },
      );
      if (downstream.status === 204) return res.status(204).end();
      const payload = await downstream.json().catch(() => null);
      if (payload === null) return next(new AppError('SERVICE_UNAVAILABLE', 'Inventory returned an invalid response.', 503));
      return res.status(downstream.status).json(payload);
    } catch {
      return next(new AppError('SERVICE_UNAVAILABLE', 'Inventory service is unavailable.', 503));
    }
  });
  router.get('/', (req, res, next) => relay(req, res, next, 'GET'));
  router.get('/search', (req, res, next) => relay(req, res, next, 'GET', undefined, '/api/events/search'));
  router.put('/:id', (req, res, next) => relay(req, res, next, 'PUT', req.params.id));
  router.delete('/:id', (req, res, next) => relay(req, res, next, 'DELETE', req.params.id));
  return router;
}

module.exports = { createEventCatalogRouter };
