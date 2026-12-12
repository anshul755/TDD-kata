const { Pool } = require('pg');

function createPool(config) {
  const connectionString =
    config.databaseUrl || config.identityDatabaseUrl || config.IDENTITY_DATABASE_URL;

  if (!connectionString) {
    throw new Error('Identity database URL is required to create a PostgreSQL pool.');
  }

  return new Pool({
    connectionString,
    max: config.poolMax || 10,
    idleTimeoutMillis: config.idleTimeoutMillis || 30_000,
    connectionTimeoutMillis: config.connectionTimeoutMillis || 2_000,
    keepAlive: true,
  });
}

async function withTransaction(pool, callback) {
  const client = await pool.connect();
  let transactionStarted = false;

  try {
    await client.query('BEGIN');
    transactionStarted = true;

    const result = await callback(client);

    await client.query('COMMIT');
    transactionStarted = false;
    return result;
  } catch (error) {
    if (transactionStarted) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        error.rollbackError = rollbackError;
      }
    }
    throw error;
  } finally {
    client.release();
  }
}

module.exports = { createPool, withTransaction };
