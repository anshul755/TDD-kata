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

function updateEventController(useCase) {
  return async (req, res, next) => {
    try { return res.json(await useCase.execute(req.params.id, req.body, { correlationId: req.id })); }
    catch (error) { return next(error); }
  };
}

function deleteEventController(useCase) {
  return async (req, res, next) => {
    try { await useCase.execute(req.params.id, { correlationId: req.id }); return res.status(204).end(); }
    catch (error) { return next(error); }
  };
}

function searchEventsController(useCase) {
  return async (req, res, next) => {
    try { return res.json(await useCase.execute(req.query)); }
    catch (error) { return next(error); }
  };
}

module.exports = { createEventController, deleteEventController, searchEventsController, updateEventController };
