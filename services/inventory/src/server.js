const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });
const { buildContainer } = require('./container');
const { createApp } = require('./app');
const { createPool } = require('./platform/db');

const databaseUrl = process.env.INVENTORY_DATABASE_URL;
const serviceToken = process.env.INVENTORY_SERVICE_TOKEN;
if (!databaseUrl || !serviceToken) {
  throw new Error('INVENTORY_DATABASE_URL and INVENTORY_SERVICE_TOKEN are required.');
}

const pool = createPool({ databaseUrl });
const app = createApp(buildContainer({ pool, serviceToken }));
const server = app.listen(Number(process.env.INVENTORY_PORT || 4103));

async function shutdown() {
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
