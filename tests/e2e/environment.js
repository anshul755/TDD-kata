const testEnvironment = Object.freeze({
  NODE_ENV: 'test',
  PORT: '4000',
  IDENTITY_PORT: '4101',
  EVENT_CATALOG_PORT: '4102',
  INVENTORY_PORT: '4103',
  BOOKING_PORT: '4104',
  JWT_SECRET: 'e2e_fixed_jwt_secret_event_ticket_2026_abcdefghijklmnopqrstuvwxyz',
  JWT_ISSUER: 'event-ticket-e2e',
  JWT_AUDIENCE: 'event-ticket-e2e-client',
  JWT_EXPIRES_IN: '30m',
  LOG_LEVEL: 'silent',
  CORS_ORIGINS: 'http://localhost:5173',
  IDENTITY_TEST_DATABASE_URL:
    process.env.IDENTITY_TEST_DATABASE_URL ||
    'postgres://etb_identity:etb_dev_password@127.0.0.1:5433/etb_identity_test',
  CATALOG_TEST_DATABASE_URL:
    process.env.CATALOG_TEST_DATABASE_URL ||
    'postgres://etb_catalog:etb_dev_password@127.0.0.1:5433/etb_catalog_test',
  INVENTORY_TEST_DATABASE_URL:
    process.env.INVENTORY_TEST_DATABASE_URL ||
    'postgres://etb_inventory:etb_dev_password@127.0.0.1:5433/etb_inventory_test',
  BOOKING_TEST_DATABASE_URL:
    process.env.BOOKING_TEST_DATABASE_URL ||
    'postgres://etb_booking:etb_dev_password@127.0.0.1:5433/etb_booking_test',
  IDENTITY_DATABASE_URL:
    process.env.IDENTITY_TEST_DATABASE_URL ||
    'postgres://etb_identity:etb_dev_password@127.0.0.1:5433/etb_identity_test',
  CATALOG_DATABASE_URL:
    process.env.CATALOG_TEST_DATABASE_URL ||
    'postgres://etb_catalog:etb_dev_password@127.0.0.1:5433/etb_catalog_test',
  INVENTORY_DATABASE_URL:
    process.env.INVENTORY_TEST_DATABASE_URL ||
    'postgres://etb_inventory:etb_dev_password@127.0.0.1:5433/etb_inventory_test',
  BOOKING_DATABASE_URL:
    process.env.BOOKING_TEST_DATABASE_URL ||
    'postgres://etb_booking:etb_dev_password@127.0.0.1:5433/etb_booking_test',
  IDENTITY_SERVICE_URL: 'http://localhost:4101',
  EVENT_CATALOG_SERVICE_URL: 'http://localhost:4102',
  INVENTORY_SERVICE_URL: 'http://localhost:4103',
  BOOKING_SERVICE_URL: 'http://localhost:4104',
  INVENTORY_SERVICE_TOKEN: 'e2e_fixed_inventory_service_token_abcdefghijklmnopqrstuvwxyz',
  BOOKING_SERVICE_TOKEN: 'e2e_fixed_booking_service_token_abcdefghijklmnopqrstuvwxyz',
  EVENT_CATALOG_SERVICE_TOKEN: 'e2e_fixed_catalog_service_token_abcdefghijklmnopqrstuvwxyz',
  REDIS_URL: 'redis://127.0.0.1:6379',
  KAFKA_BROKERS: '127.0.0.1:9092',
  VITE_API_URL: 'http://localhost:4000',
  ADMIN_EMAIL: 'e2e-admin@example.test',
  ADMIN_PASSWORD: 'E2eAdminPass123!',
});

module.exports = { testEnvironment };
