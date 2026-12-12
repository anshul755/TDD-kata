const { InvalidIdempotencyKeyError } = require('./errors');

class IdempotencyKey {
  constructor(value) {
    this.value = value;
    Object.freeze(this);
  }

  static create(raw) {
    if (raw === undefined || raw === null) return null;
    if (typeof raw !== 'string' || raw.length < 8 || raw.length > 128 || !/^[A-Za-z0-9_\-:.]+$/.test(raw)) {
      throw new InvalidIdempotencyKeyError();
    }
    return new IdempotencyKey(raw);
  }
}

module.exports = { IdempotencyKey };
