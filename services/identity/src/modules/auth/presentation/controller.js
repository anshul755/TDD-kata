const { changePasswordSchema, loginSchema, registerUserSchema } = require('./schemas');
const { z } = require('zod');
const sessionAction = z.enum(['start', 'restore', 'logout']).optional();
const emptyCommand = z.object({}).strict();

function toPublicUser(user) {
  return {
    id: user.id,
    name: user.name.value,
    email: user.email.value,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
  };
}

function createAuthController({
  registerUserUseCase,
  loginUseCase,
  changePasswordUseCase,
  browserSessions,
}) {
  return {
    register: async (req, res, next) => {
      try {
        const command = registerUserSchema.parse(req.body);
        const user = await registerUserUseCase.execute({ ...command, correlationId: req.id });
        res.status(201).json({
          user: {
            ...toPublicUser(user),
          },
        });
      } catch (error) {
        next(error);
      }
    },
    login: async (req, res, next) => {
      try {
        res.set('Cache-Control', 'no-store');
        const action = sessionAction.parse(req.get('X-Browser-Session'));
        const id = req.get('X-Session-Id');
        if (action === 'logout' || action === 'restore') emptyCommand.parse(req.body);
        if (action === 'logout') {
          await browserSessions.logout(id);
          return res.status(204).end();
        }
        const result =
          action === 'restore'
            ? await browserSessions.restore(id)
            : await loginUseCase.execute(loginSchema.parse(req.body));
        if (action === 'start') {
          const session = await browserSessions.start(result, id);
          res.set('X-Session-Id', session.id);
          res.set('X-Session-Ttl', String(session.ttl));
        }
        res.status(200).json({
          accessToken: result.accessToken,
          tokenType: result.tokenType,
          expiresIn: result.expiresIn,
          user: toPublicUser(result.user),
        });
      } catch (error) {
        next(error);
      }
    },
    changePassword: async (req, res, next) => {
      try {
        const command = changePasswordSchema.parse(req.body);
        await changePasswordUseCase.execute({ userId: req.auth.userId, ...command });
        res.status(204).end();
      } catch (error) {
        next(error);
      }
    },
  };
}

module.exports = { createAuthController };
