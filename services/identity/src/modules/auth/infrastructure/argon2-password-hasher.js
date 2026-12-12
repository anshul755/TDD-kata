const argon2 = require('argon2');

class Argon2PasswordHasher {
  hash(password) {
    return argon2.hash(password, { type: argon2.argon2id });
  }
}

module.exports = { Argon2PasswordHasher };
