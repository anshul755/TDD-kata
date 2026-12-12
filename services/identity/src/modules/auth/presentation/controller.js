const { registerUserSchema } = require('./schemas');

function createAuthController({ registerUserUseCase }) {
  return {
    register: async (req, res, next) => {
      try {
        const command = registerUserSchema.parse(req.body);
        const user = await registerUserUseCase.execute(command);
        res.status(201).json({
          user: {
            id: user.id,
            name: user.name.value,
            email: user.email.value,
            role: user.role,
            mustChangePassword: user.mustChangePassword,
          },
        });
      } catch (error) {
        next(error);
      }
    },
  };
}

module.exports = { createAuthController };
