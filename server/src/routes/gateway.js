const { createEventCatalogRouter } = require('./events');
const { createBookingRouter } = require('./bookings');

function createGatewayRouters(config) {
  return [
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
