const express = require('express');
const { AppError } = require('../platform/errors');
const { noopLimiter } = require('../middleware/rate-limit');

function createAuthRouter({ baseUrl, loginLimiter = noopLimiter, fetchImpl = fetch }) {
  const router = express.Router();

  async function relay(req, res, next, path, method) {
    try {
      const headers = { Accept: 'application/json', 'Content-Type': 'application/json' };
      if (req.get('authorization')) headers.Authorization = req.get('authorization');
      if (req.id) headers['X-Request-Id'] = req.id;
      const downstream = await fetchImpl(new URL(path, baseUrl).toString(), {
        method,
        headers,
        ...(['GET', 'DELETE'].includes(method) ? {} : { body: JSON.stringify(req.body) }),
      });
      if (downstream.status === 204) return res.status(204).end();
      const payload = await downstream.json().catch(() => null);
      if (payload === null)
        return next(
          new AppError('SERVICE_UNAVAILABLE', 'Identity returned an invalid response.', 503),
        );
      return res.status(downstream.status).json(payload);
    } catch {
      return next(new AppError('SERVICE_UNAVAILABLE', 'Identity service is unavailable.', 503));
    }
  }

  router.post('/register', (req, res, next) => relay(req, res, next, '/api/auth/register', 'POST'));
  router.post('/login', loginLimiter, (req, res, next) =>
    relay(req, res, next, '/api/auth/login', 'POST'),
  );
  router.post('/change-password', (req, res, next) =>
    relay(req, res, next, '/api/auth/change-password', 'POST'),
  );
  return router;
}

module.exports = { createAuthRouter };
