const { InvalidCredentialsError } = require('../domain/errors');
const { LoginUseCase } = require('../application/login.use-case');
const { User } = require('../domain/user');

describe('LoginUseCase', () => {
  const user = User.reconstitute({
    id: 'user-1',
    name: 'Asha Rao',
    email: 'asha@example.com',
    passwordHash: 'stored-password-hash',
    role: 'customer',
    mustChangePassword: false,
  });

  function createUseCase({ foundUser = user, validPassword = true } = {}) {
    const userRepository = { findByEmail: jest.fn().mockResolvedValue(foundUser) };
    const passwordHasher = { verify: jest.fn().mockResolvedValue(validPassword) };
    const tokenService = {
      sign: jest.fn().mockReturnValue('signed.jwt.token'),
      expiresIn: '30m',
    };

    return {
      useCase: new LoginUseCase({
        userRepository,
        passwordHasher,
        tokenService,
        dummyPasswordHash: 'argon2id$dummy-test-hash',
      }),
      userRepository,
      passwordHasher,
      tokenService,
    };
  }

  it('returns a token and user for valid credentials', async () => {
    const { useCase, passwordHasher, tokenService } = createUseCase();

    const result = await useCase.execute({ email: ' ASHA@EXAMPLE.COM ', password: 'Pass1234' });

    expect(result).toEqual({
      accessToken: 'signed.jwt.token',
      tokenType: 'Bearer',
      expiresIn: '30m',
      user,
    });
    expect(passwordHasher.verify).toHaveBeenCalledWith('Pass1234', 'stored-password-hash');
    expect(tokenService.sign).toHaveBeenCalledWith(user);
  });

  it('returns the same InvalidCredentialsError for an unknown email after dummy verification', async () => {
    const { useCase, passwordHasher, tokenService } = createUseCase({ foundUser: null });

    await expect(useCase.execute({ email: 'missing@example.com', password: 'Pass1234' }))
      .rejects.toBeInstanceOf(InvalidCredentialsError);

    expect(passwordHasher.verify).toHaveBeenCalledWith('Pass1234', 'argon2id$dummy-test-hash');
    expect(tokenService.sign).not.toHaveBeenCalled();
  });

  it('uses the same InvalidCredentialsError for a wrong password', async () => {
    const { useCase, passwordHasher, tokenService } = createUseCase({ validPassword: false });

    await expect(useCase.execute({ email: 'asha@example.com', password: 'WrongPass1' }))
      .rejects.toBeInstanceOf(InvalidCredentialsError);

    expect(passwordHasher.verify).toHaveBeenCalledWith('WrongPass1', 'stored-password-hash');
    expect(tokenService.sign).not.toHaveBeenCalled();
  });
});
