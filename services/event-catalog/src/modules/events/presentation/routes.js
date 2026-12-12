const express = require('express');
const { z } = require('zod');
const { authenticate } = require('../../../middleware/authenticate');
const { requireRole } = require('../../../middleware/require-role');
const { ValidationError } = require('../../../platform/errors');
const { createEventSchema, updateEventSchema } = require('./schemas');
const {
  createEventController,
  deleteEventController,
  searchEventsController,
  updateEventController,
} = require('./controller');

function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success)
      return next(new ValidationError('Request fields are invalid.', result.error.issues));
    req.body = result.data;
    return next();
  };
}

function validateEventId(req, res, next, id) {
  const parsed = z.string().uuid().safeParse(id);
  if (!parsed.success)
    return next(new ValidationError('Event id must be a UUID.', parsed.error.issues));
  return next();
}

function createEventRouter({
  tokenService,
  createEventUseCase,
  updateEventUseCase,
  deleteEventUseCase,
  searchEventsUseCase,
  cacheInvalidator,
  logger,
}) {
  const router = express.Router();
  router.param('id', validateEventId);
  router.get('/', authenticate(tokenService), searchEventsController(searchEventsUseCase));
  router.get('/search', authenticate(tokenService), searchEventsController(searchEventsUseCase));
  router.post(
    '/',
    authenticate(tokenService),
    requireRole('admin'),
    validateBody(createEventSchema),
    createEventController(createEventUseCase, cacheInvalidator, logger),
  );
  router.put(
    '/:id',
    authenticate(tokenService),
    requireRole('admin'),
    validateBody(updateEventSchema),
    updateEventController(updateEventUseCase, cacheInvalidator, logger),
  );
  router.delete(
    '/:id',
    authenticate(tokenService),
    requireRole('admin'),
    deleteEventController(deleteEventUseCase, cacheInvalidator, logger),
  );
  return router;
}

module.exports = { createEventRouter, validateBody };
