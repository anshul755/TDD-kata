const { z } = require('zod');

const schema = z.object({
  BOOKING_DATABASE_URL: z.string().url(),
  BOOKING_SERVICE_TOKEN: z.string().min(32),
  EVENT_CATALOG_SERVICE_URL: z.string().url(),
  EVENT_CATALOG_SERVICE_TOKEN: z.string().min(32).optional(),
  INVENTORY_SERVICE_URL: z.string().url(),
  INVENTORY_SERVICE_TOKEN: z.string().min(32),
  JWT_SECRET: z.string().min(32),
  JWT_ISSUER: z.string().min(1),
  JWT_AUDIENCE: z.string().min(1),
  BOOKING_PORT: z.coerce.number().int().min(1).max(65535).default(4104),
  MAX_TICKETS_PER_BOOKING: z.coerce.number().int().min(1).max(100).default(10),
  KAFKA_BROKERS: z.string().optional().default(''),
  REDIS_URL: z.string().url().optional(),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  RATE_LIMIT_BOOKING_MAX: z.coerce.number().int().positive().default(30),
  RATE_LIMIT_BOOKING_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
  RATE_LIMIT_CANCEL_MAX: z.coerce.number().int().positive().default(30),
  RATE_LIMIT_CANCEL_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
});

const workerSchema = z.object({
  BOOKING_DATABASE_URL: z.string().url(),
  KAFKA_BROKERS: z
    .string()
    .min(1)
    .refine((value) => value.split(',').some((broker) => broker.trim()), {
      message: 'must contain at least one broker address',
    }),
  WORKER_HEALTH_PORT: z.coerce.number().int().min(1).max(65535).default(4001),
  LOG_LEVEL: z.string().default('info'),
});

function loadConfig(env = process.env) {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Booking configuration is invalid: ${details}`);
  }
  const value = parsed.data;
  return Object.freeze({
    databaseUrl: value.BOOKING_DATABASE_URL,
    serviceToken: value.BOOKING_SERVICE_TOKEN,
    catalogUrl: value.EVENT_CATALOG_SERVICE_URL,
    catalogServiceToken: value.EVENT_CATALOG_SERVICE_TOKEN || value.BOOKING_SERVICE_TOKEN,
    inventoryUrl: value.INVENTORY_SERVICE_URL,
    inventoryServiceToken: value.INVENTORY_SERVICE_TOKEN,
    jwtSecret: value.JWT_SECRET,
    jwtIssuer: value.JWT_ISSUER,
    jwtAudience: value.JWT_AUDIENCE,
    port: value.BOOKING_PORT,
    maxTicketsPerBooking: value.MAX_TICKETS_PER_BOOKING,
    kafkaBrokers: value.KAFKA_BROKERS,
    redisUrl: value.REDIS_URL,
    logLevel: value.LOG_LEVEL,
    rateLimits: Object.freeze({
      booking: Object.freeze({
        limit: value.RATE_LIMIT_BOOKING_MAX,
        windowMs: value.RATE_LIMIT_BOOKING_WINDOW_MS,
      }),
      cancel: Object.freeze({
        limit: value.RATE_LIMIT_CANCEL_MAX,
        windowMs: value.RATE_LIMIT_CANCEL_WINDOW_MS,
      }),
    }),
  });
}

function loadWorkerConfig(env = process.env) {
  const parsed = workerSchema.safeParse(env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Booking worker configuration is invalid: ${details}`);
  }
  return Object.freeze({
    databaseUrl: parsed.data.BOOKING_DATABASE_URL,
    kafkaBrokers: parsed.data.KAFKA_BROKERS,
    workerHealthPort: parsed.data.WORKER_HEALTH_PORT,
    logLevel: parsed.data.LOG_LEVEL,
  });
}

module.exports = { loadConfig, loadWorkerConfig };
