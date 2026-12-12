const {
  Email,
  InvalidEmailError,
} = require('../domain/email');
const {
  assertPasswordPolicy,
  WeakPasswordError,
} = require('../domain/password-policy');
const { UserName } = require('../domain/user-name');
const { ROLES } = require('../domain/roles');
const { User } = require('../domain/user');
const {
  EmailTakenError,
  InvalidCredentialsError,
  UnauthenticatedError,
  ForbiddenError,
} = require('../domain/errors');
const { AppError } = require('../../../platform/errors');

describe('Email value object', () => {
  it('trims and lowercases a valid address', () => {
    const email = Email.create('  Asha.Rao@Example.COM  ');

    expect(email.value).toBe('asha.rao@example.com');
  });

  it('is immutable', () => {
    const email = Email.create('asha@example.com');

    expect(Object.isFrozen(email)).toBe(true);
    expect(Reflect.set(email, 'value', 'changed@example.com')).toBe(false);
    expect(email.value).toBe('asha@example.com');
  });

  it.each(['', '   ', 'not-an-email', 'a@b', 'ü@example.com'])('rejects invalid address %j', (raw) => {
    expect(() => Email.create(raw)).toThrow(InvalidEmailError);
  });

  it('accepts a valid address at 254 characters and rejects one over the limit', () => {
    const maximumAddress = `${'a'.repeat(64)}@${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(61)}`;

    expect(maximumAddress).toHaveLength(254);
    expect(Email.create(maximumAddress).value).toBe(maximumAddress);
    expect(() => Email.create(`${'a'.repeat(65)}@${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(61)}`))
      .toThrow(InvalidEmailError);
  });

  it('uses the standard validation error contract', () => {
    try {
      Email.create('bad');
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect(error.code).toBe('VALIDATION_ERROR');
      expect(error.httpStatus).toBe(400);
      return;
    }

    throw new Error('Expected invalid email to throw.');
  });
});

describe('password policy', () => {
  it('accepts a password with a letter, digit, and allowed length', () => {
    expect(assertPasswordPolicy('ticket123')).toBeUndefined();
  });

  it.each([
    ['7 characters', 'abc1234'],
    ['73 characters', `${'a'.repeat(71)}1a`],
    ['no digit', 'password'],
    ['no letter', '12345678'],
  ])('rejects a password with %s', (_reason, password) => {
    expect(() => assertPasswordPolicy(password)).toThrow(WeakPasswordError);
  });

  it('accepts passwords at both length boundaries', () => {
    expect(() => assertPasswordPolicy('a'.repeat(7) + '1')).not.toThrow();
    expect(() => assertPasswordPolicy('a'.repeat(70) + '1a')).not.toThrow();
  });
});

describe('UserName value object', () => {
  it('trims a valid name', () => {
    expect(UserName.create('  Asha Rao  ').value).toBe('Asha Rao');
  });

  it.each(['', '   ', 'a'.repeat(101)])('rejects invalid name %j', (name) => {
    expect(() => UserName.create(name)).toThrow();
  });

  it('accepts names at the 100 character limit', () => {
    expect(UserName.create('a'.repeat(100)).value).toHaveLength(100);
  });
});

describe('Identity auth domain errors', () => {
  it('exposes stable conflict and authentication errors', () => {
    const emailTaken = new EmailTakenError();
    const invalidCredentials = new InvalidCredentialsError();

    expect(emailTaken).toMatchObject({ code: 'EMAIL_TAKEN', httpStatus: 409 });
    expect(invalidCredentials).toMatchObject({ code: 'INVALID_CREDENTIALS', httpStatus: 401 });
    expect(new UnauthenticatedError()).toMatchObject({ code: 'UNAUTHENTICATED', httpStatus: 401 });
    expect(new ForbiddenError()).toMatchObject({ code: 'FORBIDDEN', httpStatus: 403 });
  });
});

describe('User.registerCustomer', () => {
  it('always creates a customer with validated name and email value objects', () => {
    const user = User.registerCustomer({
      name: '  Asha Rao ',
      email: ' ASHA@EXAMPLE.COM ',
      passwordHash: 'argon-hash',
    });

    expect(user).toMatchObject({
      role: ROLES.CUSTOMER,
      mustChangePassword: false,
      passwordHash: 'argon-hash',
    });
    expect(user.name.value).toBe('Asha Rao');
    expect(user.email.value).toBe('asha@example.com');
    expect(Object.isFrozen(user)).toBe(true);
  });
});
