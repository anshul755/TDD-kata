const request = require('supertest');
const { User } = require('../src/modules/auth/domain/user');
const { RegisterUserUseCase } = require('../src/modules/auth/application/register-user.use-case');
const { PostgresUserRepository } = require('../src/modules/auth/infrastructure/postgres-user.repository');
const { buildContainer } = require('../src/container');
const { createApp } = require('../src/app');
const { closeTestPool, getTestPool, resetDb } = require('./helpers/db');

describe('Identity registration persistence and API', () => {
  let pool;
  let repository;
  let app;
  let passwordHasher;

  beforeAll(() => {
    pool = getTestPool();
    repository = new PostgresUserRepository(pool);
    passwordHasher = {
      hash: jest.fn().mockResolvedValue('argon2id$test$hashed-value'),
      verify: jest.fn(async (password, passwordHash) => (
        password === 'Pass1234' && passwordHash === 'argon2id$test$hashed-value'
      )),
    };
    const container = buildContainer({
      config: {
        jwtSecret: 'identity-test-secret-not-for-production',
        jwtIssuer: 'identity.test',
        jwtAudience: 'event-ticket.test',
        jwtExpiresIn: '30m',
      },
      logger: undefined,
      pool,
      clock: { now: () => new Date('2026-06-01T12:00:00.000Z') },
      passwordHasher,
    });
    app = createApp(container);
  });

  beforeEach(async () => {
    passwordHasher.hash.mockClear();
    passwordHasher.verify.mockClear();
    await resetDb(pool);
  });

  afterAll(async () => {
    await closeTestPool();
  });

  it('creates and finds a user by normalized email and id', async () => {
    const user = User.registerCustomer({
      name: 'Asha Rao',
      email: 'ASHA@example.com',
      passwordHash: 'argon2id$hash',
    });

    const created = await repository.create(user);

    expect(created.id).toEqual(expect.any(String));
    expect((await repository.findByEmail('asha@example.com')).id).toBe(created.id);
    expect((await repository.findById(created.id)).email.value).toBe('asha@example.com');
  });

  it('maps PostgreSQL unique violation 23505 to EmailTakenError', async () => {
    const user = User.registerCustomer({
      name: 'Asha Rao',
      email: 'asha@example.com',
      passwordHash: 'argon2id$hash',
    });
    await repository.create(user);

    await expect(repository.create(user)).rejects.toMatchObject({
      code: 'EMAIL_TAKEN',
      httpStatus: 409,
    });
  });

  it('allows only one account when parallel registrations race for the same email', async () => {
    const useCase = new RegisterUserUseCase({ userRepository: repository, passwordHasher });
    const command = { name: 'Asha Rao', email: 'asha@example.com', password: 'Pass1234' };

    const results = await Promise.allSettled([
      useCase.execute(command),
      useCase.execute(command),
    ]);

    expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
    expect(results.filter(({ status }) => status === 'rejected')).toHaveLength(1);
    const { rows } = await pool.query('SELECT count(*)::int AS count FROM users WHERE email = $1', [
      'asha@example.com',
    ]);
    expect(rows[0].count).toBe(1);
  });

  it('returns a customer without a password hash from the registration API', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Asha Rao', email: 'asha@example.com', password: 'Pass1234' });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      user: {
        id: expect.any(String),
        name: 'Asha Rao',
        email: 'asha@example.com',
        role: 'customer',
        mustChangePassword: false,
      },
    });
    expect(JSON.stringify(response.body)).not.toContain('passwordHash');
    expect(passwordHasher.hash).toHaveBeenCalledWith('Pass1234');
  });

  it('rejects a role field instead of accepting an admin registration', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Asha Rao',
        email: 'asha@example.com',
        password: 'Pass1234',
        role: 'admin',
      });

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(passwordHasher.hash).not.toHaveBeenCalled();
  });

  it('returns 409 EMAIL_TAKEN for a duplicate registration', async () => {
    const body = { name: 'Asha Rao', email: 'asha@example.com', password: 'Pass1234' };
    await request(app).post('/api/auth/register').send(body).expect(201);

    const response = await request(app).post('/api/auth/register').send(body);

    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ code: 'EMAIL_TAKEN' });
  });

  it('returns 400 VALIDATION_ERROR for an invalid body', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ name: ' ', email: 'invalid', password: 'short' });

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('logs in and returns a JWT with the public user fields', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Asha Rao', email: 'asha@example.com', password: 'Pass1234',
    }).expect(201);

    const response = await request(app).post('/api/auth/login').send({
      email: ' ASHA@EXAMPLE.COM ', password: 'Pass1234',
    });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      accessToken: expect.any(String),
      tokenType: 'Bearer',
      expiresIn: '30m',
      user: {
        id: expect.any(String),
        name: 'Asha Rao',
        email: 'asha@example.com',
        role: 'customer',
        mustChangePassword: false,
      },
    });
    expect(response.body.user).not.toHaveProperty('passwordHash');
  });

  it('returns the same invalid-credentials response for unknown email and wrong password', async () => {
    const unknownEmailResponse = await request(app).post('/api/auth/login').send({
      email: 'nobody@example.com', password: 'Pass1234',
    });
    await request(app).post('/api/auth/register').send({
      name: 'Asha Rao', email: 'asha@example.com', password: 'Pass1234',
    }).expect(201);
    const wrongPasswordResponse = await request(app).post('/api/auth/login').send({
      email: 'asha@example.com', password: 'WrongPass1',
    });

    expect(unknownEmailResponse.status).toBe(401);
    expect(wrongPasswordResponse.status).toBe(401);
    expect(unknownEmailResponse.body).toMatchObject({ code: 'INVALID_CREDENTIALS' });
    expect(wrongPasswordResponse.body).toMatchObject({ code: 'INVALID_CREDENTIALS' });
    expect(unknownEmailResponse.body.message).toBe(wrongPasswordResponse.body.message);
    expect(passwordHasher.verify).toHaveBeenCalledWith('Pass1234', expect.stringMatching(/^\$argon2id\$/));
  });

  it('validates login request bodies', async () => {
    const response = await request(app).post('/api/auth/login').send({ email: 'invalid' });

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: 'VALIDATION_ERROR' });
  });
});
