const { Argon2PasswordHasher } = require('./modules/auth/infrastructure/argon2-password-hasher');
const { DUMMY_PASSWORD_HASH } = require('./modules/auth/infrastructure/dummy-password-hash');
const { JwtTokenService } = require('./modules/auth/infrastructure/jwt-token.service');
const {
  PostgresUserRepository,
} = require('./modules/auth/infrastructure/postgres-user.repository');
const { RegisterUserUseCase } = require('./modules/auth/application/register-user.use-case');
const { LoginUseCase } = require('./modules/auth/application/login.use-case');
const { ChangePasswordUseCase } = require('./modules/auth/application/change-password.use-case');
const { ProvisionAdminUseCase } = require('./modules/auth/application/provision-admin.use-case');
const { createAuthRouter } = require('./modules/auth/presentation/routes');
const { authenticate } = require('./middleware/authenticate');
const { BrowserSessions } = require('./modules/auth/application/browser-sessions');
const {
  PostgresSessionRepository,
} = require('./modules/auth/infrastructure/postgres-session.repository');

function buildContainer({ config, logger, pool, clock, passwordHasher }) {
  const userRepository = new PostgresUserRepository(pool);
  const hasher = passwordHasher || new Argon2PasswordHasher();
  const tokenService = new JwtTokenService({
    secret: config.jwtSecret,
    issuer: config.jwtIssuer,
    audience: config.jwtAudience,
    expiresIn: config.jwtExpiresIn || '30m',
    clock,
  });
  const registerUserUseCase = new RegisterUserUseCase({
    userRepository,
    passwordHasher: hasher,
  });
  const loginUseCase = new LoginUseCase({
    userRepository,
    passwordHasher: hasher,
    tokenService,
    dummyPasswordHash: DUMMY_PASSWORD_HASH,
  });
  const browserSessions = new BrowserSessions({
    sessions: new PostgresSessionRepository(pool),
    tokenService,
    clock,
  });
  const changePasswordUseCase = new ChangePasswordUseCase({
    userRepository,
    passwordHasher: hasher,
    clock,
  });
  const provisionAdminUseCase = new ProvisionAdminUseCase({
    userRepository,
    passwordHasher: hasher,
    clock,
  });

  return {
    config,
    logger,
    pool,
    clock,
    tokenService,
    repositories: { users: userRepository },
    useCases: {
      registerUser: registerUserUseCase,
      login: loginUseCase,
      changePassword: changePasswordUseCase,
      provisionAdmin: provisionAdminUseCase,
    },
    middleware: { authenticate: authenticate(tokenService) },
    routers: {
      auth: createAuthRouter({
        browserSessions,
        registerUserUseCase,
        loginUseCase,
        changePasswordUseCase,
        authenticate: authenticate(tokenService),
      }),
    },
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
