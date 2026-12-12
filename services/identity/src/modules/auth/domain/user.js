const { Email } = require('./email');
const { ROLES } = require('./roles');
const { UserName } = require('./user-name');

class User {
  constructor({ name, email, passwordHash, role, mustChangePassword }) {
    this.name = name;
    this.email = email;
    this.passwordHash = passwordHash;
    this.role = role;
    this.mustChangePassword = mustChangePassword;
    Object.freeze(this);
  }

  static registerCustomer({ name, email, passwordHash }) {
    const normalizedName = name instanceof UserName ? name : UserName.create(name);
    const normalizedEmail = email instanceof Email ? email : Email.create(email);

    if (typeof passwordHash !== 'string' || passwordHash.length === 0) {
      throw new TypeError('passwordHash is required.');
    }

    return new User({
      name: normalizedName,
      email: normalizedEmail,
      passwordHash,
      role: ROLES.CUSTOMER,
      mustChangePassword: false,
    });
  }
}

module.exports = { User };
