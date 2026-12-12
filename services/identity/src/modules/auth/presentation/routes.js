const express = require('express');
const { createAuthController } = require('./controller');

function createAuthRouter({ registerUserUseCase }) {
  const router = express.Router();
  const controller = createAuthController({ registerUserUseCase });

  router.post('/register', controller.register);
  return router;
}

module.exports = { createAuthRouter };
