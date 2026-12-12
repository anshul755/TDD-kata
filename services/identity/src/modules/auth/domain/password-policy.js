const { WeakPasswordError } = require('./errors');

function assertPasswordPolicy(raw) {
  if (typeof raw !== 'string') throw new WeakPasswordError();

  const length = [...raw].length;
  if (length < 8 || length > 72 || !/\p{L}/u.test(raw) || !/\p{N}/u.test(raw)) {
    throw new WeakPasswordError();
  }
}

module.exports = { assertPasswordPolicy };
