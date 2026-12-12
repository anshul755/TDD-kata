const { InvalidUserNameError } = require('./errors');

class UserName {
  constructor(value) {
    this.value = value;
    Object.freeze(this);
  }

  static create(raw) {
    if (typeof raw !== 'string') throw new InvalidUserNameError();

    const value = raw.trim();
    const length = [...value].length;
    if (length < 1 || length > 100) throw new InvalidUserNameError();

    return new UserName(value);
  }
}

module.exports = { UserName };
