const { createEventCatalogRouter } = require('./events');
const { createBookingRouter } = require('./bookings');
const { createAuthRouter } = require('./auth');

function createGatewayRouters(config, { rateLimiters = {} } = {}) {
  return [
    {
      path: '/api/auth',
      router: createAuthRouter({
        baseUrl: config.identityServiceUrl,
        corsOrigins: config.corsOrigins,
        loginLimiter: rateLimiters.loginLimiter,
      }),
    },
    {
      path: '/api/events',
      router: createEventCatalogRouter({
        baseUrl: config.eventCatalogServiceUrl,
        inventoryBaseUrl: config.inventoryServiceUrl,
        bookingBaseUrl: config.bookingServiceUrl,
      }),
    },
    { path: '/api/bookings', router: createBookingRouter({ baseUrl: config.bookingServiceUrl }) },
  ];
}

module.exports = { createGatewayRouters };
