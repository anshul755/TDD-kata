const { createHash, randomBytes } = require('node:crypto');
const request = require('supertest');
const { buildContainer } = require('../src/container');
const { createApp } = require('../src/app');
const { closeTestPool, getTestPool, resetDb } = require('./helpers/db');

const pool = getTestPool();
const credentials = { email: 'session@example.test', password: 'Pass1234' };
let now;
const container = buildContainer({
  pool,
  config: { jwtSecret: randomBytes(32), jwtIssuer: 'test', jwtAudience: 'test' },
  clock: { now: () => new Date(now) },
  passwordHasher: {
    hash: async (value) => createHash('sha256').update(value).digest('hex'),
    verify: async (value, hash) => createHash('sha256').update(value).digest('hex') === hash,
  },
});
const app = createApp(container);
function browser(action, id) {
  const call = request(app).post('/api/auth/login').set('X-Browser-Session', action);
  if (id) call.set('X-Session-Id', id);
  return call.send(action === 'start' ? credentials : {});
}

beforeEach(async () => {
  now = Date.parse('2026-12-13T00:00:00Z');
  await resetDb(pool);
  await request(app)
    .post('/api/auth/register')
    .send({ ...credentials, name: 'Session Test' })
    .expect(201);
});
afterAll(closeTestPool);

it('stores only a digest and restores the current user without extending the original JWT deadline', async () => {
  const login = await browser('start').expect(200);
  const id = login.headers['x-session-id'];
  expect(typeof id).toBe('string');
  expect(id.length).toBe(43);
  expect(JSON.stringify(login.body).includes(id)).toBe(false);
  const { rows } = await pool.query('SELECT session_hash FROM browser_sessions');
  expect(rows[0].session_hash.equals(createHash('sha256').update(id).digest())).toBe(true);
  now += 29 * 60000;
  const restored = await browser('restore', id).expect(200);
  expect(restored.body.user).toEqual(login.body.user);
  expect(restored.body.expiresIn).toBe('60s');
  expect(container.tokenService.verify(restored.body.accessToken).exp).toBe(
    container.tokenService.verify(login.body.accessToken).exp,
  );
  now += 60000;
  await browser('restore', id).expect(401);
});

it('rejects unknown ids, revokes a logged-out session and leaves another device signed in', async () => {
  const first = (await browser('start')).headers['x-session-id'];
  const second = (await browser('start')).headers['x-session-id'];
  await browser('restore', 'X'.repeat(43)).expect(401);
  await browser('logout', first).expect(204);
  await browser('logout', first).expect(204);
  await browser('restore', first).expect(401);
  await browser('restore', second).expect(200);
});

it('revokes browser sessions on password change', async () => {
  const login = await browser('start').expect(200);
  await request(app)
    .post('/api/auth/change-password')
    .set('Authorization', 'Bearer ' + login.body.accessToken)
    .send({ currentPassword: credentials.password, newPassword: 'NewPass1234' })
    .expect(204);
  await browser('restore', login.headers['x-session-id']).expect(401);
});

it('never upgrades an existing browser session when a customer becomes an admin', async () => {
  const login = await browser('start').expect(200);
  await container.repositories.users.promoteToAdmin(login.body.user.id, container.clock.now());
  await browser('restore', login.headers['x-session-id']).expect(401);
});
