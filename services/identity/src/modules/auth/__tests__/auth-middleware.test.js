const express = require('express');
const request = require('supertest');
const { JwtTokenService } = require('../infrastructure/jwt-token.service');
const { authenticate } = require('../../../middleware/authenticate');
const { requireRole } = require('../../../middleware/require-role');
const { errorHandler } = require('../../../middleware/error-handler');
const { requestId } = require('../../../middleware/request-id');

describe('Identity authentication and role middleware', () => {
  function setup() {
    let time = new Date('2026-06-01T12:00:00.000Z');
    const clock = { now: () => new Date(time) };
    const tokenService = new JwtTokenService({
      secret: 'middleware-test-secret-not-for-production',
      issuer: 'identity.middleware.test',
      audience: 'event-ticket.middleware.test',
      expiresIn: '1s',
      clock,
    });
    const auth = authenticate(tokenService);
    const router = express.Router();
    router.get('/_test/protected', auth, (req, res) => res.json(req.auth));
    router.get('/_test/admin', auth, requireRole('admin'), (req, res) => res.json(req.auth));

    const app = express();
    app.use(requestId);
    app.use(router);
    app.use(errorHandler);

    return {
      app,
      tokenService,
      setTime: (value) => { time = new Date(value); },
    };
  }

  it('sets req.auth from a valid Bearer token', async () => {
    const { app, tokenService } = setup();
    const token = tokenService.sign({ id: 'user-1', role: 'customer' });

    const response = await request(app)
      .get('/_test/protected')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ userId: 'user-1', role: 'customer' });
  });

  it.each([undefined, 'Basic abc', 'Bearer invalid.token.value'])('rejects missing or invalid bearer token %j', async (authorization) => {
    const { app } = setup();
    const testRequest = request(app).get('/_test/protected');
    if (authorization) testRequest.set('Authorization', authorization);

    const response = await testRequest;

    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({ code: 'UNAUTHENTICATED' });
  });

  it('rejects expired bearer tokens', async () => {
    const { app, tokenService, setTime } = setup();
    const token = tokenService.sign({ id: 'user-1', role: 'customer' });
    setTime('2026-06-01T12:00:02.000Z');

    const response = await request(app)
      .get('/_test/protected')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({ code: 'UNAUTHENTICATED' });
  });

  it('forbids customers from admin routes and permits admins', async () => {
    const { app, tokenService } = setup();
    const customerToken = tokenService.sign({ id: 'user-1', role: 'customer' });
    const adminToken = tokenService.sign({ id: 'user-2', role: 'admin' });

    const customerResponse = await request(app)
      .get('/_test/admin')
      .set('Authorization', `Bearer ${customerToken}`);
    const adminResponse = await request(app)
      .get('/_test/admin')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(customerResponse.status).toBe(403);
    expect(customerResponse.body).toMatchObject({ code: 'FORBIDDEN' });
    expect(adminResponse.status).toBe(200);
    expect(adminResponse.body).toEqual({ userId: 'user-2', role: 'admin' });
  });
});
