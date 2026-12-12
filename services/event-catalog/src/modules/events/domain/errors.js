const { AppError } = require('../../../platform/errors');

class EventCodeTakenError extends AppError {
  constructor() {
    super('EVENT_CODE_TAKEN', 'An event with this code already exists.', 409);
  }
}

module.exports = { EventCodeTakenError };
