const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });

const { systemClock } = require('../src/platform/clock');
const { createPool } = require('../src/platform/db');
const { buildContainer } = require('../src/container');
const { Email } = require('../src/modules/auth/domain/email');
const { assertPasswordPolicy } = require('../src/modules/auth/domain/password-policy');
const { AppError } = require('../src/platform/errors');

function configurationError(message) {
  const error = new Error(message);
  error.code = 'ADMIN_CONFIG_ERROR';
  return error;
}

async function runCreateAdmin({
  env = process.env,
  pool: injectedPool,
  poolFactory = createPool,
  containerBuilder = buildContainer,
  clock = systemClock,
} = {}) {
  if (typeof env.ADMIN_EMAIL !== 'string' || env.ADMIN_EMAIL.trim() === '') {
    throw configurationError('ADMIN_EMAIL must be set to provision the Identity administrator.');
  }
  if (typeof env.ADMIN_PASSWORD !== 'string' || env.ADMIN_PASSWORD.length === 0) {
    throw configurationError('ADMIN_PASSWORD must be set to provision the Identity administrator.');
  }

  const email = Email.create(env.ADMIN_EMAIL);
  assertPasswordPolicy(env.ADMIN_PASSWORD);
  const config = {
    databaseUrl: env.IDENTITY_DATABASE_URL || env.DATABASE_URL,
    jwtSecret: env.JWT_SECRET,
    jwtIssuer: env.JWT_ISSUER,
    jwtAudience: env.JWT_AUDIENCE,
    jwtExpiresIn: env.JWT_EXPIRES_IN || '30m',
  };
  const pool = injectedPool || poolFactory(config);

  try {
    const container = containerBuilder({ config, logger: undefined, pool, clock });
    return await container.useCases.provisionAdmin.execute({
      email: email.value,
      password: env.ADMIN_PASSWORD,
    });
  } finally {
    if (!injectedPool) await pool.end();
  }
}

async function main() {
  try {
    await runCreateAdmin();
    console.log('Admin account provisioned. Sign in and change your password.');
  } catch (error) {
    if (error.code === 'ADMIN_CONFIG_ERROR' || error instanceof AppError) {
      console.error(error.message);
    } else {
      console.error('Admin provisioning failed. Check Identity database connectivity and configuration.');
    }
    process.exitCode = 1;
  }
}

if (require.main === module) main();

module.exports = { runCreateAdmin };
