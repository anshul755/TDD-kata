const { z } = require('zod');

const configSchema = z.object({
  CATALOG_DATABASE_URL: z.string().url(),
  INVENTORY_SERVICE_URL: z.string().url(),
  INVENTORY_SERVICE_TOKEN: z.string().min(32),
  BOOKING_SERVICE_URL: z.string().url().default('http://localhost:4104'),
  BOOKING_SERVICE_TOKEN: z.string().min(32).optional(),
  JWT_SECRET: z.string().min(32),
  JWT_ISSUER: z.string().min(1),
  JWT_AUDIENCE: z.string().min(1),
  PORT: z.coerce.number().int().min(1).max(65535).default(4102),
});

function loadConfig(env = process.env) {
  const result = configSchema.safeParse(env);
  if (!result.success) {
    const message = result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ');
    throw new Error(`Event Catalog configuration is invalid: ${message}`);
  }
  return {
    databaseUrl: result.data.CATALOG_DATABASE_URL,
    inventoryServiceUrl: result.data.INVENTORY_SERVICE_URL,
    inventoryServiceToken: result.data.INVENTORY_SERVICE_TOKEN,
    bookingServiceUrl: result.data.BOOKING_SERVICE_URL,
    bookingServiceToken: result.data.BOOKING_SERVICE_TOKEN || result.data.INVENTORY_SERVICE_TOKEN,
    jwtSecret: result.data.JWT_SECRET,
    jwtIssuer: result.data.JWT_ISSUER,
    jwtAudience: result.data.JWT_AUDIENCE,
    port: result.data.PORT,
  };
}

module.exports = { loadConfig };
