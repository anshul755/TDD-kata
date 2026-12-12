const { InvalidCredentialsError, PasswordReuseError } = require('../domain/errors');
const { assertPasswordPolicy } = require('../domain/password-policy');

class ChangePasswordUseCase {
  constructor({ userRepository, passwordHasher, clock }) {
    this.userRepository = userRepository;
    this.passwordHasher = passwordHasher;
    this.clock = clock;
  }

  async execute({ userId, currentPassword, newPassword }) {
    const user = await this.userRepository.findById(userId);
    if (!user) throw new InvalidCredentialsError();

    const currentPasswordMatches = await this.passwordHasher.verify(
      currentPassword,
      user.passwordHash,
    );
    if (!currentPasswordMatches) throw new InvalidCredentialsError();

    assertPasswordPolicy(newPassword);
    const newPasswordMatches = await this.passwordHasher.verify(newPassword, user.passwordHash);
    if (newPasswordMatches) throw new PasswordReuseError();

    const passwordHash = await this.passwordHasher.hash(newPassword);
    await this.userRepository.updatePassword(user.id, passwordHash, this.clock.now());
  }
}

module.exports = { ChangePasswordUseCase };
