const { CreateEventUseCase } = require('./modules/events/application/create-event.use-case');
const { PostgresEventRepository } = require('./modules/events/infrastructure/postgres-event.repository');
const { InventoryServiceClient } = require('./modules/events/infrastructure/inventory-service.client');
const outboxRepository = require('./modules/messaging/infrastructure/outbox.repository');
const { TokenService } = require('./platform/token.service');
const { systemClock } = require('./platform/clock');
const { withTransaction } = require('./platform/db');

function buildContainer({ config, logger, pool, clock = systemClock, inventoryRepository, tokenService, idGenerator }) {
  const eventRepository = new PostgresEventRepository();
  const inventoryClient = inventoryRepository || new InventoryServiceClient({
    baseUrl: config.inventoryServiceUrl,
    serviceToken: config.inventoryServiceToken,
  });
  const transaction = (callback) => withTransaction(pool, callback);
  const createEvent = new CreateEventUseCase({
    eventRepository,
    inventoryRepository: inventoryClient,
    outboxRepository,
    transaction,
    clock,
    idGenerator,
    logger,
  });

  return {
    config,
    logger,
    pool,
    clock,
    tokenService: tokenService || new TokenService({
      secret: config.jwtSecret,
      issuer: config.jwtIssuer,
      audience: config.jwtAudience,
    }),
    repositories: { events: eventRepository, inventory: inventoryClient, outbox: outboxRepository },
    useCases: { createEvent },
    transaction,
  };
}

module.exports = { buildContainer };
