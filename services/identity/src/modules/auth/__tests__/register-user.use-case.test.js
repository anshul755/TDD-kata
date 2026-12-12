const { EmailTakenError } = require('../domain/errors');
const { RegisterUserUseCase } = require('../application/register-user.use-case');

describe('RegisterUserUseCase', () => {
  function createUseCase({ existingUser = null } = {}) {
    const userRepository = {
      findByEmail: jest.fn().mockResolvedValue(existingUser),
      create: jest.fn(async (user) => ({ ...user, id: 'user-1' })),
    };
    const passwordHasher = { hash: jest.fn().mockResolvedValue('argon2id$hashed-value') };

    return {
      useCase: new RegisterUserUseCase({ userRepository, passwordHasher }),
      userRepository,
      passwordHasher,
    };
  }

  it('creates a customer and normalizes the email before persistence', async () => {
    const { useCase, userRepository, passwordHasher } = createUseCase();

    await useCase.execute({ name: ' Asha Rao ', email: ' ASHA@EXAMPLE.COM ', password: 'Pass1234' });

    expect(userRepository.create).toHaveBeenCalledWith(expect.objectContaining({
      role: 'customer',
      email: expect.objectContaining({ value: 'asha@example.com' }),
      name: expect.objectContaining({ value: 'Asha Rao' }),
    }));
    expect(passwordHasher.hash).toHaveBeenCalledWith('Pass1234');
  });

  it('rejects an already registered normalized email', async () => {
    const { useCase, userRepository, passwordHasher } = createUseCase({ existingUser: { id: 'existing' } });

    await expect(useCase.execute({
      name: 'Asha Rao',
      email: ' ASHA@EXAMPLE.COM ',
      password: 'Pass1234',
    })).rejects.toBeInstanceOf(EmailTakenError);

    expect(passwordHasher.hash).not.toHaveBeenCalled();
    expect(userRepository.create).not.toHaveBeenCalled();
  });

  it('never passes plaintext password to the user repository', async () => {
    const { useCase, userRepository, passwordHasher } = createUseCase();
    const password = 'Pass1234';

    await useCase.execute({ name: 'Asha Rao', email: 'asha@example.com', password });

    const [persistedUser] = userRepository.create.mock.calls[0];
    expect(passwordHasher.hash).toHaveBeenCalledWith(password);
    expect(persistedUser.passwordHash).toBe('argon2id$hashed-value');
    expect(persistedUser.passwordHash).not.toBe(password);
  });
});
