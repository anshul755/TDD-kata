const express = require('express');
const { z } = require('zod');
const { AppError, ForbiddenError, ValidationError } = require('../platform/errors');
const { noopLimiter } = require('../middleware/rate-limit');

const cookieName = '__Host-etb';
const cookieOptions = { secure: true, httpOnly: true, sameSite: 'strict', path: '/' };
const sessionId = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const sessionAction = z.enum(['start', 'restore', 'logout']);
const emptyCommand = z.object({}).strict();

function readSessionCookie(req) {
  const prefix = cookieName + '=';
  const cookies = (req.get('Cookie') || '')
    .split(';')
    .map((value) => value.trim())
    .filter((value) => value.startsWith(prefix));
  if (cookies.length !== 1) return null;
  const id = sessionId.safeParse(cookies[0].slice(prefix.length));
  return id.success ? id.data : null;
}

function createAuthRouter({
  baseUrl,
  corsOrigins = [],
  loginLimiter = noopLimiter,
  fetchImpl = fetch,
}) {
  const router = express.Router();

  async function relay(req, res, next, path, method, action, id) {
    try {
      const headers = { Accept: 'application/json', 'Content-Type': 'application/json' };
      if (req.get('authorization')) headers.Authorization = req.get('authorization');
      if (req.id) headers['X-Request-Id'] = req.id;
      if (action) headers['X-Browser-Session'] = action;
      if (id) headers['X-Session-Id'] = id;
      const downstream = await fetchImpl(new URL(path, baseUrl).toString(), {
        method,
        headers,
        ...(['GET', 'DELETE'].includes(method) ? {} : { body: JSON.stringify(req.body) }),
      });
      if (
        (action === 'logout' && downstream.status === 204) ||
        (action === 'restore' && downstream.status === 401)
      ) {
        res.clearCookie(cookieName, cookieOptions);
      }
      if (downstream.status === 204) return res.status(204).end();
      const payload = await downstream.json().catch(() => null);
      if (payload === null)
        return next(
          new AppError('SERVICE_UNAVAILABLE', 'Identity returned an invalid response.', 503),
        );
      if (action === 'start' && downstream.status === 200) {
        const newId = sessionId.parse(downstream.headers.get('X-Session-Id'));
        const seconds = z.coerce
          .number()
          .int()
          .positive()
          .parse(downstream.headers.get('X-Session-Ttl'));
        res.cookie(cookieName, newId, { ...cookieOptions, maxAge: seconds * 1000 });
      }
      return res.status(downstream.status).json(payload);
    } catch {
      return next(new AppError('SERVICE_UNAVAILABLE', 'Identity service is unavailable.', 503));
    }
  }

  router.post('/register', (req, res, next) => relay(req, res, next, '/api/auth/register', 'POST'));
  router.post('/login', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    const action = sessionAction.optional().parse(req.get('X-Browser-Session'));
    let id;
    if (action) {
      const origin = req.get('Origin');
      if (!origin || origin === 'null' || !corsOrigins.includes(origin)) throw new ForbiddenError();
      if (!req.is('application/json')) throw new ValidationError();
      id = readSessionCookie(req);
      if (action !== 'start') {
        emptyCommand.parse(req.body);
        if (!id) {
          if (action === 'logout') res.clearCookie(cookieName, cookieOptions);
          return res.status(204).end();
        }
        return relay(req, res, next, '/api/auth/login', 'POST', action, id);
      }
    }
    return loginLimiter(req, res, (error) =>
      error ? next(error) : relay(req, res, next, '/api/auth/login', 'POST', action, id),
    );
  });
  router.post('/change-password', (req, res, next) =>
    relay(req, res, next, '/api/auth/change-password', 'POST'),
  );
  return router;
}

module.exports = { createAuthRouter };
