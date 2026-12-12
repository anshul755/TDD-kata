const { z } = require('zod');

const registerUserSchema = z.object({
  name: z.string(),
  email: z.string(),
  password: z.string(),
}).strict();

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
}).strict();

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(1),
}).strict();

module.exports = { changePasswordSchema, loginSchema, registerUserSchema };
