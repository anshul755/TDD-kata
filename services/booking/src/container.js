const { CreateBookingUseCase } = require('./modules/bookings/application/create-booking.use-case');
const { CancelBookingUseCase } = require('./modules/bookings/application/cancel-booking.use-case');
const {
  PostgresBookingRepository,
} = require('./modules/bookings/infrastructure/postgres-booking.repository');
const { CatalogQuoteClient } = require('./modules/bookings/infrastructure/catalog-quote.client');
const {
  InventoryReservationClient,
} = require('./modules/bookings/infrastructure/inventory-reservation.client');
const outboxRepository = require('./modules/messaging/infrastructure/outbox.repository');
const { BookingTransaction } = require('./modules/bookings/infrastructure/booking-transaction');
const { TokenService } = require('./platform/token.service');
const { systemClock } = require('./platform/clock');

function buildContainer({
  config,
  pool,
  redis = null,
  clock = systemClock,
  logger = { error: () => undefined },
  tokenService,
}) {
  const bookingRepository = new PostgresBookingRepository();
  const transaction = new BookingTransaction(pool);
  const createBooking = new CreateBookingUseCase({
    bookingRepository,
    outboxRepository,
    transaction,
    catalogClient: new CatalogQuoteClient({
      baseUrl: config.catalogUrl,
      serviceToken: config.catalogServiceToken,
    }),
    inventoryClient: new InventoryReservationClient({
      baseUrl: config.inventoryUrl,
      serviceToken: config.inventoryServiceToken,
    }),
    clock,
    maxTicketsPerBooking: config.maxTicketsPerBooking,
  });
  const cancelBooking = new CancelBookingUseCase({
    bookingRepository,
    outboxRepository,
    transaction,
    inventoryClient: new InventoryReservationClient({
      baseUrl: config.inventoryUrl,
      serviceToken: config.inventoryServiceToken,
    }),
    clock,
  });
  return {
    config,
    pool,
    redis,
    logger,
    serviceToken: config.serviceToken,
    tokenService:
      tokenService ||
      new TokenService({
        secret: config.jwtSecret,
        issuer: config.jwtIssuer,
        audience: config.jwtAudience,
        clock,
      }),
    bookingRepository,
    useCases: { createBooking, cancelBooking },
    transaction,
    clock,
  };
}

module.exports = { buildContainer };
