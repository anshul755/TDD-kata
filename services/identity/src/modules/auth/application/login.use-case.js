const { Email } = require('../domain/email');
const { InvalidCredentialsError } = require('../domain/errors');

class LoginUseCase {
  constructor({ userRepository, passwordHasher, tokenService, dummyPasswordHash }) {
    this.userRepository = userRepository;
    this.passwordHasher = passwordHasher;
    this.tokenService = tokenService;
    this.dummyPasswordHash = dummyPasswordHash;
  }

  async execute({ email, password }) {
    const normalizedEmail = Email.create(email);
    const user = await this.userRepository.findByEmail(normalizedEmail);
    const passwordHash = user ? user.passwordHash : this.dummyPasswordHash;
    const passwordMatches = await this.passwordHasher.verify(password, passwordHash);

    if (!user || !passwordMatches) throw new InvalidCredentialsError();

    return {
      accessToken: this.tokenService.sign(user),
      tokenType: 'Bearer',
      expiresIn: this.tokenService.expiresIn,
      user,
    };
  }
}

module.exports = { LoginUseCase };
