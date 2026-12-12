const { Email } = require('../domain/email');
const { EmailTakenError } = require('../domain/errors');
const { assertPasswordPolicy } = require('../domain/password-policy');
const { User } = require('../domain/user');
const { UserName } = require('../domain/user-name');

class RegisterUserUseCase {
  constructor({ userRepository, passwordHasher }) {
    this.userRepository = userRepository;
    this.passwordHasher = passwordHasher;
  }

  async execute({ name, email, password, correlationId }) {
    const normalizedName = UserName.create(name);
    const normalizedEmail = Email.create(email);
    assertPasswordPolicy(password);

    const existingUser = await this.userRepository.findByEmail(normalizedEmail);
    if (existingUser) throw new EmailTakenError();

    const passwordHash = await this.passwordHasher.hash(password);
    const user = User.registerCustomer({
      name: normalizedName,
      email: normalizedEmail,
      passwordHash,
    });

    return correlationId
      ? this.userRepository.create(user, { correlationId })
      : this.userRepository.create(user);
  }
}

module.exports = { RegisterUserUseCase };
