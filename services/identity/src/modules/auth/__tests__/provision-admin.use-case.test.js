const { ProvisionAdminUseCase } = require('../application/provision-admin.use-case');

describe('ProvisionAdminUseCase', () => {
  function createUseCase({ existingUser = null } = {}) {
    const userRepository = {
      findByEmail: jest.fn().mockResolvedValue(existingUser),
      create: jest.fn(async (user) => ({ ...user, id: 'admin-1' })),
      promoteToAdmin: jest.fn(async (id) => ({ ...existingUser, id, role: 'admin', mustChangePassword: true })),
    };
    const passwordHasher = { hash: jest.fn().mockResolvedValue('argon2id$provisioned-hash') };
    const clock = { now: jest.fn(() => new Date('2026-06-01T12:00:00.000Z')) };

    return {
      useCase: new ProvisionAdminUseCase({ userRepository, passwordHasher, clock }),
      userRepository,
      passwordHasher,
      clock,
    };
  }

  it('creates a first admin with a forced password change', async () => {
    const { useCase, userRepository, passwordHasher } = createUseCase();

    const admin = await useCase.execute({ email: ' ADMIN@EXAMPLE.COM ', password: 'AdminPass123' });

    expect(passwordHasher.hash).toHaveBeenCalledWith('AdminPass123');
    expect(userRepository.create).toHaveBeenCalledWith(expect.objectContaining({
      email: expect.objectContaining({ value: 'admin@example.com' }),
      role: 'admin',
      mustChangePassword: true,
      passwordHash: 'argon2id$provisioned-hash',
    }));
    expect(admin.role).toBe('admin');
  });

  it('promotes an existing customer without changing its password', async () => {
    const existingUser = {
      id: 'customer-1',
      role: 'customer',
      mustChangePassword: false,
      passwordHash: 'existing-password-hash',
    };
    const { useCase, userRepository, passwordHasher } = createUseCase({ existingUser });

    const admin = await useCase.execute({ email: 'customer@example.com', password: 'AdminPass123' });

    expect(admin).toMatchObject({ role: 'admin', mustChangePassword: true });
    expect(userRepository.promoteToAdmin).toHaveBeenCalledWith('customer-1', expect.any(Date));
    expect(userRepository.create).not.toHaveBeenCalled();
    expect(passwordHasher.hash).not.toHaveBeenCalled();
  });

  it('is idempotent when the same admin is provisioned more than once', async () => {
    let savedUser;
    const userRepository = {
      findByEmail: jest.fn(async () => savedUser),
      create: jest.fn(async (user) => {
        savedUser = { ...user, id: 'admin-1' };
        return savedUser;
      }),
      promoteToAdmin: jest.fn(async () => savedUser),
    };
    const passwordHasher = { hash: jest.fn().mockResolvedValue('argon2id$provisioned-hash') };
    const clock = { now: () => new Date('2026-06-01T12:00:00.000Z') };
    const useCase = new ProvisionAdminUseCase({ userRepository, passwordHasher, clock });
    const input = { email: 'admin@example.com', password: 'AdminPass123' };

    await useCase.execute(input);
    const repeated = await useCase.execute(input);

    expect(userRepository.create).toHaveBeenCalledTimes(1);
    expect(userRepository.promoteToAdmin).toHaveBeenCalledTimes(1);
    expect(repeated).toMatchObject({ role: 'admin', mustChangePassword: true });
  });

  it('requires the configured password and never supplies a default', async () => {
    const { useCase, userRepository, passwordHasher } = createUseCase();

    await expect(useCase.execute({ email: 'admin@example.com' })).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    });

    expect(passwordHasher.hash).not.toHaveBeenCalled();
    expect(userRepository.create).not.toHaveBeenCalled();
  });
});
