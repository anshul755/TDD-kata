const express = require('express');
const { createAuthController } = require('./controller');

function createAuthRouter({ registerUserUseCase, loginUseCase }) {
  const router = express.Router();
  const controller = createAuthController({ registerUserUseCase, loginUseCase });

  router.post('/register', controller.register);
  router.post('/login', controller.login);
  return router;
}

module.exports = { createAuthRouter };
