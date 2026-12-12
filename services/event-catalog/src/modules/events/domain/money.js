const { ValidationError } = require('../../../platform/errors');

const MAX_MONEY_MINOR = 1_000_000_000;

class Money {
  constructor(value) {
    this.value = value;
    Object.freeze(this);
  }

  static create(value) {
    if (!Number.isSafeInteger(value) || value < 0 || value > MAX_MONEY_MINOR) {
      throw new ValidationError(`Price must be an integer from 0 to ${MAX_MONEY_MINOR} paise.`);
    }
    return new Money(value);
  }
}

module.exports = { MAX_MONEY_MINOR, Money };
