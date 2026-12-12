const { ValidationError } = require('../../../platform/errors');

class Capacity {
  constructor(value) {
    this.value = value;
    Object.freeze(this);
  }

  static create(value) {
    if (!Number.isInteger(value) || value < 1 || value > 100000) {
      throw new ValidationError('Capacity must be an integer from 1 to 100000.');
    }
    return new Capacity(value);
  }
}

module.exports = { Capacity };
