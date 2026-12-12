const express = require('express');
const { AppError } = require('../platform/errors');

function createBookingRouter({ baseUrl, fetchImpl = fetch }) {
  const router = express.Router();
  router.get('/me', async (req, res, next) => {
    try {
      const headers = { Accept: 'application/json' };
      if (req.get('authorization')) headers.Authorization = req.get('authorization');
      if (req.id) headers['X-Request-Id'] = req.id;
      const response = await fetchImpl(new URL('/api/bookings/me', baseUrl).toString(), { headers });
      const payload = await response.json().catch(() => null);
      if (payload === null) return next(new AppError('SERVICE_UNAVAILABLE', 'Booking returned an invalid response.', 503));
      return res.status(response.status).json(payload);
    } catch {
      return next(new AppError('SERVICE_UNAVAILABLE', 'Booking service is unavailable.', 503));
    }
  });
  router.post('/:id/cancel', async (req, res, next) => {
    try {
      const headers = { Accept: 'application/json' };
      if (req.get('authorization')) headers.Authorization = req.get('authorization');
      if (req.id) headers['X-Request-Id'] = req.id;
      const response = await fetchImpl(
        new URL(`/api/bookings/${encodeURIComponent(req.params.id)}/cancel`, baseUrl).toString(),
        { method: 'POST', headers },
      );
      if (response.status === 204) return res.status(204).end();
      const payload = await response.json().catch(() => null);
      if (payload === null) return next(new AppError('SERVICE_UNAVAILABLE', 'Booking returned an invalid response.', 503));
      return res.status(response.status).json(payload);
    } catch {
      return next(new AppError('SERVICE_UNAVAILABLE', 'Booking service is unavailable.', 503));
    }
  });
  return router;
}

module.exports = { createBookingRouter };
