const { Argon2PasswordHasher } = require('./modules/auth/infrastructure/argon2-password-hasher');
const { PostgresUserRepository } = require('./modules/auth/infrastructure/postgres-user.repository');
const { RegisterUserUseCase } = require('./modules/auth/application/register-user.use-case');
const { createAuthRouter } = require('./modules/auth/presentation/routes');

function buildContainer({ config, logger, pool, clock, passwordHasher }) {
  const userRepository = new PostgresUserRepository(pool);
  const hasher = passwordHasher || new Argon2PasswordHasher();
  const registerUserUseCase = new RegisterUserUseCase({
    userRepository,
    passwordHasher: hasher,
  });

  return {
    config,
    logger,
    pool,
    clock,
    repositories: { users: userRepository },
    useCases: { registerUser: registerUserUseCase },
    routers: { auth: createAuthRouter({ registerUserUseCase }) },
    readinessChecks: [
      {
        name: 'postgres',
        required: true,
        check: () => pool.query('SELECT 1'),
      },
    ],
  };
}

module.exports = { buildContainer };

