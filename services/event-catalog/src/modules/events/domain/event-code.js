const { ValidationError } = require('../../../platform/errors');

class EventCode {
  constructor(value) {
    this.value = value;
    Object.freeze(this);
  }

  static create(raw) {
    if (typeof raw !== 'string') throw new ValidationError('Event code must be text.');
    const value = raw.trim().toUpperCase();
    if (value.length < 3 || value.length > 30 || !/^[A-Z0-9_-]+$/.test(value)) {
      throw new ValidationError('Event code must be 3–30 characters using letters, numbers, hyphens or underscores.');
    }
    return new EventCode(value);
  }
}

module.exports = { EventCode };
