const express = require('express');
const { authenticate } = require('../../../middleware/authenticate');
const { requireRole } = require('../../../middleware/require-role');
const { ValidationError } = require('../../../platform/errors');
const { createEventSchema } = require('./schemas');
const { createEventController } = require('./controller');

function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) return next(new ValidationError('Request fields are invalid.', result.error.issues));
    req.body = result.data;
    return next();
  };
}

function createEventRouter({ tokenService, createEventUseCase }) {
  const router = express.Router();
  router.post('/', authenticate(tokenService), requireRole('admin'), validateBody(createEventSchema), createEventController(createEventUseCase));
  return router;
}

module.exports = { createEventRouter, validateBody };
