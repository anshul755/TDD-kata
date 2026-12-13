const express = require('express');
const { createAuthController } = require('./controller');

function createAuthRouter({
  registerUserUseCase,
  loginUseCase,
  changePasswordUseCase,
  authenticate,
  browserSessions,
}) {
  const router = express.Router();
  const controller = createAuthController({
    browserSessions,
    registerUserUseCase,
    loginUseCase,
    changePasswordUseCase,
  });

  router.post('/register', controller.register);
  router.post('/login', controller.login);
  router.post('/change-password', authenticate, controller.changePassword);
  return router;
}

module.exports = { createAuthRouter };
