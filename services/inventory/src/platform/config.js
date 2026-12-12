const { z } = require('zod');

const schema = z.object({
  INVENTORY_DATABASE_URL: z.string().url(),
  INVENTORY_SERVICE_TOKEN: z.string().min(32),
  JWT_SECRET: z.string().min(32),
  JWT_ISSUER: z.string().min(1),
  JWT_AUDIENCE: z.string().min(1),
  INVENTORY_PORT: z.coerce.number().int().min(1).max(65535).default(4103),
});

function loadConfig(env = process.env) {
  const result = schema.safeParse(env);
  if (!result.success) {
    const details = result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ');
    throw new Error(`Inventory configuration is invalid: ${details}`);
  }
  return Object.freeze({
    databaseUrl: result.data.INVENTORY_DATABASE_URL,
    serviceToken: result.data.INVENTORY_SERVICE_TOKEN,
    jwtSecret: result.data.JWT_SECRET,
    jwtIssuer: result.data.JWT_ISSUER,
    jwtAudience: result.data.JWT_AUDIENCE,
    port: result.data.INVENTORY_PORT,
  });
}

module.exports = { loadConfig };
