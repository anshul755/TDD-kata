const { CreateEventUseCase } = require('./modules/events/application/create-event.use-case');
const {
  PostgresEventRepository,
} = require('./modules/events/infrastructure/postgres-event.repository');
const {
  InventoryServiceClient,
} = require('./modules/events/infrastructure/inventory-service.client');
const { BookingServiceClient } = require('./modules/events/infrastructure/booking-service.client');
const { UpdateEventUseCase } = require('./modules/events/application/update-event.use-case');
const { DeleteEventUseCase } = require('./modules/events/application/delete-event.use-case');
const { SearchEventsUseCase } = require('./modules/events/application/search-events.use-case');
const { EventQueryRepository } = require('./modules/events/infrastructure/event-query.repository');
const outboxRepository = require('./modules/messaging/infrastructure/outbox.repository');
const { TokenService } = require('./platform/token.service');
const { systemClock } = require('./platform/clock');
const { withTransaction } = require('./platform/db');
const { createCatalogCacheInvalidator } = require('./modules/events/infrastructure/catalog-cache');

function buildContainer({
  config,
  logger,
  pool,
  clock = systemClock,
  inventoryRepository,
  bookingRepository,
  tokenService,
  idGenerator,
  redis = null,
}) {
  const eventRepository = new PostgresEventRepository();
  const eventQueryRepository = new EventQueryRepository(pool);
  const inventoryClient =
    inventoryRepository ||
    new InventoryServiceClient({
      baseUrl: config.inventoryServiceUrl,
      serviceToken: config.inventoryServiceToken,
    });
  const transaction = (callback) => withTransaction(pool, callback);
  const bookingClient =
    bookingRepository ||
    new BookingServiceClient({
      baseUrl: config.bookingServiceUrl || 'http://localhost:4104',
      serviceToken: config.bookingServiceToken || config.inventoryServiceToken,
    });
  const createEvent = new CreateEventUseCase({
    eventRepository,
    inventoryRepository: inventoryClient,
    outboxRepository,
    transaction,
    clock,
    idGenerator,
    logger,
  });
  const updateEvent = new UpdateEventUseCase({
    eventRepository,
    bookingRepository: bookingClient,
    inventoryRepository: inventoryClient,
    outboxRepository,
    transaction,
    clock,
  });
  const deleteEvent = new DeleteEventUseCase({
    eventRepository,
    inventoryRepository: inventoryClient,
    outboxRepository,
    transaction,
    clock,
  });
  const searchEvents = new SearchEventsUseCase({
    eventQueryRepository,
    inventoryRepository: inventoryClient,
    clock,
    redisSafe: redis?.redisSafe || null,
    logger,
  });
  const cacheInvalidator = redis
    ? createCatalogCacheInvalidator({ redisSafe: redis.redisSafe, logger })
    : null;

  return {
    config,
    logger,
    pool,
    redis,
    clock,
    cacheInvalidator,
    tokenService:
      tokenService ||
      new TokenService({
        secret: config.jwtSecret,
        issuer: config.jwtIssuer,
        audience: config.jwtAudience,
      }),
    repositories: {
      events: eventRepository,
      eventQueries: eventQueryRepository,
      inventory: inventoryClient,
      bookings: bookingClient,
      outbox: outboxRepository,
    },
    useCases: { createEvent, updateEvent, deleteEvent, searchEvents },
    transaction,
  };
}

module.exports = { buildContainer };
