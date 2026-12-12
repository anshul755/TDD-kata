const { z } = require('zod');

const registerUserSchema = z.object({
  name: z.string(),
  email: z.string(),
  password: z.string(),
}).strict();

module.exports = { registerUserSchema };
