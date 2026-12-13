const request = require('supertest');
const { Writable } = require('node:stream');
const { createApp } = require('../src/app');
const { createAuthRouter } = require('../src/routes/auth');
const { createLogger } = require('../src/platform/logger');

const origin = 'https://tickets.example';
const id = 'A'.repeat(43);
const path = '/api/auth/login';
const logs = [];
const logger = createLogger(
  {},
  new Writable({
    write(chunk, encoding, done) {
      logs.push(chunk.toString());
      done();
    },
  }),
);
const fetchImpl = jest.fn();
const app = createApp({
  config: { corsOrigins: [origin] },
  logger,
  routers: [
    {
      path: '/api/auth',
      router: createAuthRouter({
        baseUrl: 'http://identity',
        corsOrigins: [origin],
        fetchImpl,
      }),
    },
  ],
});
const call = (action) =>
  request(app).post(path).set('Origin', origin).set('X-Browser-Session', action);
beforeEach(() => {
  fetchImpl.mockReset();
  logs.length = 0;
});

it('issues a secure first-party cookie, enables credentialed CORS and never logs credentials', async () => {
  fetchImpl.mockResolvedValue(
    new Response(JSON.stringify({ accessToken: 'test-access' }), {
      headers: { 'X-Session-Id': id, 'X-Session-Ttl': '1800' },
    }),
  );
  const response = await call('start')
    .set('Cookie', 'other=private-cookie')
    .send({ email: 'a@example.test', password: 'example' })
    .expect(200);
  expect(response.headers['access-control-allow-credentials']).toBe('true');
  expect(response.headers['access-control-allow-origin']).toBe(origin);
  expect(response.headers['cache-control']).toMatch(/no-store/);
  const cookie = response.headers['set-cookie'][0];
  for (const part of [
    '__Host-etb=' + id,
    'HttpOnly',
    'Secure',
    'SameSite=Strict',
    'Path=/',
    'Max-Age=1800',
  ]) {
    expect(cookie.includes(part)).toBe(true);
  }
  expect(cookie).not.toMatch(/Domain=/);
  expect(response.headers['x-session-id']).toBeUndefined();
  expect(logs.join('').includes(id)).toBe(false);
  expect(logs.join('').includes('private-cookie')).toBe(false);
});

it('only relays the session id from the cookie, ignoring injected headers and other cookies', async () => {
  fetchImpl.mockResolvedValue(new Response(JSON.stringify({ accessToken: 'test-access' })));
  const response = await call('restore')
    .set('Cookie', 'other=private-cookie; __Host-etb=' + id)
    .set('X-Session-Id', 'untrusted')
    .send({})
    .expect(200);
  const headers = new Headers(fetchImpl.mock.calls[0][1].headers);
  expect(headers.get('x-session-id') === id).toBe(true);
  expect(headers.get('cookie')).toBeNull();
  expect(response.headers['set-cookie']).toBeUndefined();
  expect(logs.join('').includes(id)).toBe(false);
});

it('clears cookies on logout and invalid sessions', async () => {
  fetchImpl
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ code: 'UNAUTHENTICATED' }), { status: 401 }),
    );
  for (const [action, status] of [
    ['logout', 204],
    ['restore', 401],
  ]) {
    const response = await call(action)
      .set('Cookie', '__Host-etb=' + id)
      .send({})
      .expect(status);
    expect(response.headers['set-cookie'][0]).toMatch(/^__Host-etb=;.*Expires=.*1970/);
  }
});

it('rejects cross-origin and missing-origin browser commands before contacting Identity', async () => {
  for (const action of ['start', 'restore', 'logout']) {
    await call(action).set('Origin', 'https://other.example').send({}).expect(403);
    await request(app).post(path).set('X-Browser-Session', action).send({}).expect(403);
  }
  expect(fetchImpl).not.toHaveBeenCalled();
});

it('treats an absent cookie as anonymous and never accepts a session id from JSON', async () => {
  await call('restore').send({}).expect(204);
  await call('restore').send({ sessionId: id }).expect(400);
  expect(fetchImpl).not.toHaveBeenCalled();
});
