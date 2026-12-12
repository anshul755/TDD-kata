const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });
const { Pool } = require('pg');
const { createApp } = require('./app');
const { PostgresBookingRepository } = require('./modules/bookings/infrastructure/postgres-booking.repository');

const databaseUrl = process.env.BOOKING_DATABASE_URL;
const serviceToken = process.env.BOOKING_SERVICE_TOKEN || process.env.INVENTORY_SERVICE_TOKEN;
if (!databaseUrl || !serviceToken) throw new Error('BOOKING_DATABASE_URL and BOOKING_SERVICE_TOKEN are required.');
const pool = new Pool({ connectionString: databaseUrl, max: 10, connectionTimeoutMillis: 2000 });
const server = createApp({ serviceToken, pool, bookingRepository: new PostgresBookingRepository() })
  .listen(Number(process.env.BOOKING_PORT || 4104));

function shutdown() {
  server.close(async () => { await pool.end(); process.exit(0); });
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
