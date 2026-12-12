const request = require('supertest');
const { runCreateAdmin } = require('../scripts/create-admin');
const { ProvisionAdminUseCase } = require('../src/modules/auth/application/provision-admin.use-case');
const { PostgresUserRepository } = require('../src/modules/auth/infrastructure/postgres-user.repository');
const { User } = require('../src/modules/auth/domain/user');
const { Argon2PasswordHasher } = require('../src/modules/auth/infrastructure/argon2-password-hasher');
const { buildContainer } = require('../src/container');
const { createApp } = require('../src/app');
const { systemClock } = require('../src/platform/clock');
const { closeTestPool, getTestPool, resetDb } = require('./helpers/db');

const jwtConfig = {
  JWT_SECRET: 'identity-admin-test-secret-not-for-production',
  JWT_ISSUER: 'identity.admin.test',
  JWT_AUDIENCE: 'event-ticket.admin.test',
  JWT_EXPIRES_IN: '30m',
};

describe('Identity admin provisioning', () => {
  let pool;
  let repository;
  let passwordHasher;

  beforeAll(() => {
    pool = getTestPool();
    repository = new PostgresUserRepository(pool);
    passwordHasher = new Argon2PasswordHasher();
  });

  beforeEach(async () => resetDb(pool));

  afterAll(async () => closeTestPool());

  it('creates an admin through the script and allows that admin to log in', async () => {
    const env = {
      ...jwtConfig,
      IDENTITY_DATABASE_URL: 'postgres://etb_identity:etb_dev_password@127.0.0.1:5433/etb_identity_test',
      ADMIN_EMAIL: 'first.admin@example.com',
      ADMIN_PASSWORD: 'AdminPass123',
    };

    await runCreateAdmin({ env, pool });

    const container = buildContainer({
      config: {
        jwtSecret: env.JWT_SECRET,
        jwtIssuer: env.JWT_ISSUER,
        jwtAudience: env.JWT_AUDIENCE,
        jwtExpiresIn: env.JWT_EXPIRES_IN,
      },
      logger: undefined,
      pool,
      clock: systemClock,
    });
    const response = await request(createApp(container)).post('/api/auth/login').send({
      email: 'first.admin@example.com',
      password: 'AdminPass123',
    });

    expect(response.status).toBe(200);
    expect(response.body.user).toMatchObject({
      email: 'first.admin@example.com',
      role: 'admin',
      mustChangePassword: true,
    });
    expect(response.body.user).not.toHaveProperty('passwordHash');
  });

  it('promotes an existing customer and preserves their password hash', async () => {
    const customer = await repository.create(User.registerCustomer({
      name: 'Existing Customer',
      email: 'existing@example.com',
      passwordHash: 'existing-hash',
    }));
    const useCase = new ProvisionAdminUseCase({
      userRepository: repository,
      passwordHasher,
      clock: systemClock,
    });

    const admin = await useCase.execute({ email: 'existing@example.com', password: 'AdminPass123' });

    expect(admin).toMatchObject({
      id: customer.id,
      role: 'admin',
      mustChangePassword: true,
      passwordHash: 'existing-hash',
    });
  });

  it('is idempotent when provisioning the same admin twice', async () => {
    const env = {
      ...jwtConfig,
      IDENTITY_DATABASE_URL: 'postgres://etb_identity:etb_dev_password@127.0.0.1:5433/etb_identity_test',
      ADMIN_EMAIL: 'repeat.admin@example.com',
      ADMIN_PASSWORD: 'AdminPass123',
    };

    await runCreateAdmin({ env, pool });
    const first = await repository.findByEmail('repeat.admin@example.com');
    await runCreateAdmin({ env, pool });
    const repeated = await repository.findByEmail('repeat.admin@example.com');
    const { rows } = await pool.query('SELECT count(*)::int AS count FROM users WHERE email = $1', [
      'repeat.admin@example.com',
    ]);

    expect(repeated.id).toBe(first.id);
    expect(rows[0].count).toBe(1);
    expect(repeated.mustChangePassword).toBe(true);
  });

  it('requires explicit environment credentials and has no fallback password', async () => {
    const poolFactory = jest.fn();

    await expect(runCreateAdmin({ env: { ...jwtConfig, ADMIN_EMAIL: 'admin@example.com' }, poolFactory }))
      .rejects.toThrow(/ADMIN_PASSWORD/);
    await expect(runCreateAdmin({
      env: { ...jwtConfig, ADMIN_EMAIL: 'admin@example.com', ADMIN_PASSWORD: 'weak' },
      poolFactory,
    })).rejects.toThrow(/Password/);

    expect(poolFactory).not.toHaveBeenCalled();
  });
});
