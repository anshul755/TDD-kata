const { PostgresInventoryRepository } = require('./modules/inventory/infrastructure/postgres-inventory.repository');
const { withTransaction } = require('./platform/db');

function buildContainer({ pool, serviceToken, logger = { error: () => undefined } }) {
  const inventoryRepository = new PostgresInventoryRepository();
  return {
    pool,
    serviceToken,
    logger,
    inventoryRepository,
    transaction: (callback) => withTransaction(pool, callback),
  };
}

module.exports = { buildContainer };
