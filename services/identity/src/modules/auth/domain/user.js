const { Email } = require('./email');
const { ROLES } = require('./roles');
const { UserName } = require('./user-name');

class User {
  constructor({ id = null, name, email, passwordHash, role, mustChangePassword }) {
    this.id = id;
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

  static provisionAdmin({ name = 'Administrator', email, passwordHash }) {
    const normalizedName = name instanceof UserName ? name : UserName.create(name);
    const normalizedEmail = email instanceof Email ? email : Email.create(email);

    if (typeof passwordHash !== 'string' || passwordHash.length === 0) {
      throw new TypeError('passwordHash is required.');
    }

    return new User({
      name: normalizedName,
      email: normalizedEmail,
      passwordHash,
      role: ROLES.ADMIN,
      mustChangePassword: true,
    });
  }

  static reconstitute({ id, name, email, passwordHash, role, mustChangePassword }) {
    return new User({
      id,
      name: name instanceof UserName ? name : UserName.create(name),
      email: email instanceof Email ? email : Email.create(email),
      passwordHash,
      role,
      mustChangePassword,
    });
  }
}

module.exports = { User };
