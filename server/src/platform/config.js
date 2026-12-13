const { z } = require('zod');

const configSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  JWT_ISSUER: z.string().trim().min(1, 'is required'),
  JWT_AUDIENCE: z.string().trim().min(1, 'is required'),
  JWT_JWKS_URL: z.string().url().optional(),
  IDENTITY_SERVICE_URL: z.string().url().default('http://localhost:4101'),
  EVENT_CATALOG_SERVICE_URL: z.string().url().default('http://localhost:4102'),
  INVENTORY_SERVICE_URL: z.string().url().default('http://localhost:4103'),
  BOOKING_SERVICE_URL: z.string().url().default('http://localhost:4104'),
  CORS_ORIGINS: z.string().default('http://localhost:5173,http://127.0.0.1:5173'),
  REDIS_URL: z.string().url().optional(),
  RATE_LIMIT_GLOBAL_MAX: z.coerce.number().int().positive().default(300),
  RATE_LIMIT_GLOBAL_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
  RATE_LIMIT_LOGIN_MAX: z.coerce.number().int().positive().default(10),
  RATE_LIMIT_LOGIN_WINDOW_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(15 * 60_000),
  KAFKA_BROKERS: z.string().optional(),
  METRICS_TOKEN: z.string().min(1).optional(),
  REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(15_000),
  READINESS_TIMEOUT_MS: z.coerce.number().int().positive().default(2_000),
  INTEGRITY_OUTBOX_MAX_AGE_MINUTES: z.coerce.number().int().positive().default(15),
});

function parseList(value) {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function loadConfig(env = process.env) {
  const result = configSchema.safeParse(env);

  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'configuration'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid API Gateway configuration: ${issues}`);
  }

  const values = result.data;

  return Object.freeze({
    nodeEnv: values.NODE_ENV,
    port: values.PORT,
    logLevel: values.LOG_LEVEL,
    jwtIssuer: values.JWT_ISSUER,
    jwtAudience: values.JWT_AUDIENCE,
    jwtJwksUrl: values.JWT_JWKS_URL,
    identityServiceUrl: values.IDENTITY_SERVICE_URL,
    eventCatalogServiceUrl: values.EVENT_CATALOG_SERVICE_URL,
    inventoryServiceUrl: values.INVENTORY_SERVICE_URL,
    bookingServiceUrl: values.BOOKING_SERVICE_URL,
    corsOrigins: parseList(values.CORS_ORIGINS),
    redisUrl: values.REDIS_URL,
    rateLimits: Object.freeze({
      global: Object.freeze({
        limit: values.RATE_LIMIT_GLOBAL_MAX,
        windowMs: values.RATE_LIMIT_GLOBAL_WINDOW_MS,
      }),
      login: Object.freeze({
        limit: values.RATE_LIMIT_LOGIN_MAX,
        windowMs: values.RATE_LIMIT_LOGIN_WINDOW_MS,
      }),
    }),
    kafkaBrokers: values.KAFKA_BROKERS ? parseList(values.KAFKA_BROKERS) : undefined,
    metricsToken: values.METRICS_TOKEN,
    requestTimeoutMs: values.REQUEST_TIMEOUT_MS,
    readinessTimeoutMs: values.READINESS_TIMEOUT_MS,
    integrityOutboxMaxAgeMinutes: values.INTEGRITY_OUTBOX_MAX_AGE_MINUTES,
  });
}

module.exports = { loadConfig };
