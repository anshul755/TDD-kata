function createEventController(createEventUseCase) {
  return async function createEvent(req, res, next) {
    try {
      const event = await createEventUseCase.execute(req.body, { correlationId: req.id });
      return res.status(201).json(event);
    } catch (error) {
      return next(error);
    }
  };
}

module.exports = { createEventController };
