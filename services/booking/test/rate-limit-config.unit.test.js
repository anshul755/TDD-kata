const { describe, expect, it } = require('@jest/globals');
const { loadConfig } = require('../src/platform/config');

const validEnv = {
  BOOKING_DATABASE_URL: 'postgres://booking:booking@localhost:5432/booking',
  BOOKING_SERVICE_TOKEN: 'booking-service-token-1234567890123456',
  EVENT_CATALOG_SERVICE_URL: 'http://localhost:4102',
  INVENTORY_SERVICE_URL: 'http://localhost:4103',
  INVENTORY_SERVICE_TOKEN: 'inventory-service-token-123456789012',
  JWT_SECRET: 'booking-jwt-secret-1234567890123456',
  JWT_ISSUER: 'identity.test',
  JWT_AUDIENCE: 'ticket-client.test',
};

describe('Booking rate-limit config', () => {
  it('provides the requested per-user defaults', () => {
    expect(loadConfig(validEnv).rateLimits).toEqual({
      booking: { limit: 30, windowMs: 60_000 },
      cancel: { limit: 30, windowMs: 60_000 },
    });
  });

  it('accepts configured per-user limits', () => {
    expect(loadConfig({ ...validEnv, RATE_LIMIT_BOOKING_MAX: '8' }).rateLimits.booking.limit).toBe(
      8,
    );
    expect(
      loadConfig({ ...validEnv, RATE_LIMIT_CANCEL_WINDOW_MS: '500' }).rateLimits.cancel.windowMs,
    ).toBe(500);
  });
});
