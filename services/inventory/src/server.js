const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });
const { buildContainer } = require('./container');
const { createApp } = require('./app');
const { createPool } = require('./platform/db');
const { TokenService } = require('./platform/token.service');
const { loadConfig } = require('./platform/config');

const config = loadConfig();
const pool = createPool({ databaseUrl: config.databaseUrl });
const tokenService = new TokenService({ secret: config.jwtSecret, issuer: config.jwtIssuer, audience: config.jwtAudience });
const app = createApp(buildContainer({ pool, serviceToken: config.serviceToken, tokenService }));
const server = app.listen(config.port);

async function shutdown() {
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
