const { PostgresInventoryRepository } = require('./modules/inventory/infrastructure/postgres-inventory.repository');
const { AddSeatsUseCase } = require('./modules/inventory/application/add-seats.use-case');
const { ReserveSeatsUseCase } = require('./modules/inventory/application/reserve-seats.use-case');
const outboxRepository = require('./modules/messaging/infrastructure/outbox.repository');
const { withTransaction } = require('./platform/db');
const { systemClock } = require('./platform/clock');

function buildContainer({ pool, serviceToken, tokenService, clock = systemClock, logger = { error: () => undefined } }) {
  const inventoryRepository = new PostgresInventoryRepository();
  const transaction = (callback) => withTransaction(pool, callback);
  const addSeats = new AddSeatsUseCase({
    eventRepository: inventoryRepository,
    inventoryRepository,
    outboxRepository,
    transaction,
    clock,
  });
  const reserveSeats = new ReserveSeatsUseCase({
    eventRepository: inventoryRepository,
    inventoryRepository,
    outboxRepository,
    transaction,
    clock,
  });
  return {
    pool,
    serviceToken,
    logger,
    inventoryRepository,
    tokenService,
    clock,
    useCases: { addSeats, reserveSeats },
    transaction,
  };
}

module.exports = { buildContainer };
