const { loadConfig } = require('../src/platform/config');

const validEnv = {
  JWT_ISSUER: 'https://identity.example.test',
  JWT_AUDIENCE: 'event-ticket-booking-client',
};

describe('loadConfig', () => {
  it('loads gateway configuration without a shared database URL or signing secret', () => {
    const config = loadConfig(validEnv);

    expect(config.jwtIssuer).toBe(validEnv.JWT_ISSUER);
    expect(config.jwtAudience).toBe(validEnv.JWT_AUDIENCE);
    expect(config).not.toHaveProperty('databaseUrl');
    expect(config).not.toHaveProperty('jwtSecret');
  });

  it('applies gateway defaults and service URL defaults', () => {
    const config = loadConfig(validEnv);

    expect(config.port).toBe(4000);
    expect(config.logLevel).toBe('info');
    expect(config.corsOrigins).toEqual(['http://localhost:5173', 'http://127.0.0.1:5173']);
    expect(config.identityServiceUrl).toBe('http://localhost:4101');
    expect(config.eventCatalogServiceUrl).toBe('http://localhost:4102');
    expect(config.inventoryServiceUrl).toBe('http://localhost:4103');
    expect(config.bookingServiceUrl).toBe('http://localhost:4104');
    expect(config.redisUrl).toBeUndefined();
    expect(config.kafkaBrokers).toBeUndefined();
    expect(config.metricsToken).toBeUndefined();
    expect(config.requestTimeoutMs).toBe(15_000);
    expect(config.readinessTimeoutMs).toBe(2_000);
    expect(config.integrityOutboxMaxAgeMinutes).toBe(15);
    expect(config.rateLimits).toEqual({
      global: { limit: 300, windowMs: 60_000 },
      login: { limit: 10, windowMs: 900_000 },
    });
  });

  it('requires readable JWT issuer and audience settings', () => {
    expect(() => loadConfig({ JWT_AUDIENCE: validEnv.JWT_AUDIENCE })).toThrow(/JWT_ISSUER/);
    expect(() => loadConfig({ JWT_ISSUER: validEnv.JWT_ISSUER })).toThrow(/JWT_AUDIENCE/);
  });

  it('parses comma-separated CORS origins and optional infrastructure URLs', () => {
    const config = loadConfig({
      ...validEnv,
      CORS_ORIGINS: 'http://localhost:5173, https://admin.example.test',
      REDIS_URL: 'redis://localhost:6379',
      KAFKA_BROKERS: 'localhost:9092,localhost:9093',
      PORT: '4400',
    });

    expect(config.corsOrigins).toEqual(['http://localhost:5173', 'https://admin.example.test']);
    expect(config.redisUrl).toBe('redis://localhost:6379');
    expect(config.kafkaBrokers).toEqual(['localhost:9092', 'localhost:9093']);
    expect(config.port).toBe(4400);
    expect(config.rateLimits.global.limit).toBe(300);
  });

  it('loads configured gateway rate-limit thresholds', () => {
    const config = loadConfig({
      ...validEnv,
      RATE_LIMIT_GLOBAL_MAX: '75',
      RATE_LIMIT_GLOBAL_WINDOW_MS: '30000',
      RATE_LIMIT_LOGIN_MAX: '4',
      RATE_LIMIT_LOGIN_WINDOW_MS: '120000',
    });

    expect(config.rateLimits).toEqual({
      global: { limit: 75, windowMs: 30_000 },
      login: { limit: 4, windowMs: 120_000 },
    });
  });

  it('loads metrics access and operational thresholds from env', () => {
    const config = loadConfig({
      ...validEnv,
      METRICS_TOKEN: 'metrics-access-token',
      REQUEST_TIMEOUT_MS: '9000',
      READINESS_TIMEOUT_MS: '1500',
      INTEGRITY_OUTBOX_MAX_AGE_MINUTES: '25',
    });
    expect(config.metricsToken).toBe('metrics-access-token');
    expect(config.requestTimeoutMs).toBe(9000);
    expect(config.readinessTimeoutMs).toBe(1500);
    expect(config.integrityOutboxMaxAgeMinutes).toBe(25);
  });

  it('rejects invalid port values with a readable error', () => {
    expect(() => loadConfig({ ...validEnv, PORT: 'not-a-port' })).toThrow(/PORT/);
  });
});
