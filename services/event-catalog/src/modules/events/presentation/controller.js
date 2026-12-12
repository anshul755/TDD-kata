async function invalidateCache(cacheInvalidator, logger) {
  try {
    await cacheInvalidator?.invalidate();
  } catch (error) {
    logger?.warn?.(
      { error: error.message },
      'Catalog cache invalidation failed after committed mutation',
    );
  }
}

function createEventController(createEventUseCase, cacheInvalidator, logger) {
  return async function createEvent(req, res, next) {
    try {
      const event = await createEventUseCase.execute(req.body, { correlationId: req.id });
      await invalidateCache(cacheInvalidator, logger);
      return res.status(201).json(event);
    } catch (error) {
      return next(error);
    }
  };
}

function updateEventController(useCase, cacheInvalidator, logger) {
  return async (req, res, next) => {
    try {
      const event = await useCase.execute(req.params.id, req.body, { correlationId: req.id });
      await invalidateCache(cacheInvalidator, logger);
      return res.json(event);
    } catch (error) {
      return next(error);
    }
  };
}

function deleteEventController(useCase, cacheInvalidator, logger) {
  return async (req, res, next) => {
    try {
      await useCase.execute(req.params.id, { correlationId: req.id });
      await invalidateCache(cacheInvalidator, logger);
      return res.status(204).end();
    } catch (error) {
      return next(error);
    }
  };
}

function searchEventsController(useCase) {
  return async (req, res, next) => {
    try {
      return res.json(await useCase.execute(req.query));
    } catch (error) {
      return next(error);
    }
  };
}

module.exports = {
  createEventController,
  deleteEventController,
  invalidateCache,
  searchEventsController,
  updateEventController,
};
