const { Email } = require('../domain/email');
const { EmailTakenError } = require('../domain/errors');
const { assertPasswordPolicy } = require('../domain/password-policy');
const { User } = require('../domain/user');
const { UserName } = require('../domain/user-name');

class ProvisionAdminUseCase {
  constructor({ userRepository, passwordHasher, clock }) {
    this.userRepository = userRepository;
    this.passwordHasher = passwordHasher;
    this.clock = clock;
  }

  async execute({ email, password }) {
    const normalizedEmail = Email.create(email);
    assertPasswordPolicy(password);

    const existingUser = await this.userRepository.findByEmail(normalizedEmail);
    if (existingUser) {
      return this.userRepository.promoteToAdmin(existingUser.id, this.clock.now());
    }

    const passwordHash = await this.passwordHasher.hash(password);
    const admin = User.provisionAdmin({
      name: UserName.create('Administrator'),
      email: normalizedEmail,
      passwordHash,
    });

    try {
      return await this.userRepository.create(admin);
    } catch (error) {
      if (!(error instanceof EmailTakenError)) throw error;
      const racedUser = await this.userRepository.findByEmail(normalizedEmail);
      if (!racedUser) throw error;
      return this.userRepository.promoteToAdmin(racedUser.id, this.clock.now());
    }
  }
}

module.exports = { ProvisionAdminUseCase };
