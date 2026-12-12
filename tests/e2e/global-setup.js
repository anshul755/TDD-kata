const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { testEnvironment } = require('./environment');

const root = path.resolve(__dirname, '../..');

async function globalSetup() {
  const env = { ...process.env, ...testEnvironment };
  const services = ['identity', 'event-catalog', 'inventory', 'booking'];
  for (const service of services) {
    execFileSync(process.execPath, ['scripts/migrate.js', 'test'], {
      cwd: path.join(root, 'services', service),
      env,
      stdio: 'inherit',
    });
  }

  Object.assign(process.env, env);
  const identityDb = require('../../services/identity/test/helpers/db');
  const catalogDb = require('../../services/event-catalog/test/helpers/db');
  const inventoryDb = require('../../services/inventory/test/helpers/db');
  const bookingDb = require('../../services/booking/test/helpers/db');
  const pools = [
    identityDb.getTestPool(),
    catalogDb.getTestPool(),
    inventoryDb.getTestPool(),
    bookingDb.getPool(),
  ];

  try {
    await identityDb.resetDb(pools[0]);
    await catalogDb.resetDb(pools[1]);
    await inventoryDb.resetDb(pools[2]);
    await bookingDb.resetDb();

    const { buildContainer } = require('../../services/identity/src/container');
    const { systemClock } = require('../../services/identity/src/platform/clock');
    const container = buildContainer({
      config: {
        jwtSecret: env.JWT_SECRET,
        jwtIssuer: env.JWT_ISSUER,
        jwtAudience: env.JWT_AUDIENCE,
        jwtExpiresIn: env.JWT_EXPIRES_IN,
      },
      logger: undefined,
      pool: pools[0],
      clock: systemClock,
    });
    await container.useCases.provisionAdmin.execute({
      email: env.ADMIN_EMAIL,
      password: env.ADMIN_PASSWORD,
    });
    await pools[0].query('UPDATE users SET must_change_password = false WHERE email = $1', [
      env.ADMIN_EMAIL.toLowerCase(),
    ]);
  } finally {
    await Promise.all([
      identityDb.closeTestPool(),
      catalogDb.closeTestPool(),
      inventoryDb.closeTestPool(),
      bookingDb.closePool(),
    ]);
  }
}

module.exports = globalSetup;
