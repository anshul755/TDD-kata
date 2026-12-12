const { loginSchema, registerUserSchema } = require('./schemas');

function toPublicUser(user) {
  return {
    id: user.id,
    name: user.name.value,
    email: user.email.value,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
  };
}

function createAuthController({ registerUserUseCase, loginUseCase }) {
  return {
    register: async (req, res, next) => {
      try {
        const command = registerUserSchema.parse(req.body);
        const user = await registerUserUseCase.execute(command);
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
        const command = loginSchema.parse(req.body);
        const result = await loginUseCase.execute(command);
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
  };
}

module.exports = { createAuthController };
