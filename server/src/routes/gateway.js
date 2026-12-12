const { createEventCatalogRouter } = require('./events');

function createGatewayRouters(config) {
  return [
    {
      path: '/api/events',
      router: createEventCatalogRouter({ baseUrl: config.eventCatalogServiceUrl }),
    },
  ];
}

module.exports = { createGatewayRouters };
