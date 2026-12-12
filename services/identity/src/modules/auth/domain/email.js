const { InvalidEmailError } = require('./errors');

const EMAIL_PATTERN = /^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?)+$/i;

class Email {
  constructor(value) {
    this.value = value;
    Object.freeze(this);
  }

  static create(raw) {
    if (typeof raw !== 'string') throw new InvalidEmailError();

    const value = raw.trim().toLowerCase();
    const [localPart] = value.split('@');
    const domainPart = value.slice(value.indexOf('@') + 1);
    const labels = domainPart.split('.');
    const validLabels = labels.every((label) => label.length <= 63);

    if (
      value.length > 254 ||
      !EMAIL_PATTERN.test(value) ||
      localPart.length > 64 ||
      localPart.startsWith('.') ||
      localPart.endsWith('.') ||
      localPart.includes('..') ||
      !validLabels ||
      labels[labels.length - 1]?.length < 2
    ) {
      throw new InvalidEmailError();
    }

    return new Email(value);
  }
}

module.exports = { Email };
