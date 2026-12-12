const { InvalidCredentialsError } = require('../domain/errors');
const { ChangePasswordUseCase } = require('../application/change-password.use-case');

describe('ChangePasswordUseCase', () => {
  function createUseCase({ currentPasswordMatches = true, newPasswordMatches = false } = {}) {
    const user = {
      id: 'user-1',
      passwordHash: 'stored-password-hash',
      role: 'admin',
      mustChangePassword: true,
    };
    const userRepository = {
      findById: jest.fn().mockResolvedValue(user),
      updatePassword: jest.fn().mockResolvedValue({ ...user, mustChangePassword: false }),
    };
    const passwordHasher = {
      verify: jest.fn()
        .mockResolvedValueOnce(currentPasswordMatches)
        .mockResolvedValueOnce(newPasswordMatches),
      hash: jest.fn().mockResolvedValue('new-password-hash'),
    };
    const clock = { now: jest.fn(() => new Date('2026-06-01T12:00:00.000Z')) };

    return {
      useCase: new ChangePasswordUseCase({ userRepository, passwordHasher, clock }),
      userRepository,
      passwordHasher,
      clock,
    };
  }

  it('verifies current password, stores the new hash, and clears mustChangePassword', async () => {
    const { useCase, userRepository, passwordHasher, clock } = createUseCase();

    await useCase.execute({ userId: 'user-1', currentPassword: 'OldPass123', newPassword: 'NewPass456' });

    expect(passwordHasher.verify).toHaveBeenNthCalledWith(1, 'OldPass123', 'stored-password-hash');
    expect(passwordHasher.verify).toHaveBeenNthCalledWith(2, 'NewPass456', 'stored-password-hash');
    expect(passwordHasher.hash).toHaveBeenCalledWith('NewPass456');
    expect(userRepository.updatePassword).toHaveBeenCalledWith(
      'user-1',
      'new-password-hash',
      new Date('2026-06-01T12:00:00.000Z'),
    );
    expect(clock.now).toHaveBeenCalledTimes(1);
  });

  it('rejects an incorrect current password with InvalidCredentialsError', async () => {
    const { useCase, userRepository, passwordHasher } = createUseCase({ currentPasswordMatches: false });

    await expect(useCase.execute({
      userId: 'user-1', currentPassword: 'WrongPass1', newPassword: 'NewPass456',
    })).rejects.toBeInstanceOf(InvalidCredentialsError);

    expect(passwordHasher.verify).toHaveBeenCalledTimes(1);
    expect(userRepository.updatePassword).not.toHaveBeenCalled();
  });

  it('rejects a weak new password', async () => {
    const { useCase, userRepository, passwordHasher } = createUseCase();

    await expect(useCase.execute({
      userId: 'user-1', currentPassword: 'OldPass123', newPassword: 'weak',
    })).rejects.toMatchObject({ code: 'VALIDATION_ERROR', httpStatus: 400 });

    expect(userRepository.updatePassword).not.toHaveBeenCalled();
    expect(passwordHasher.hash).not.toHaveBeenCalled();
  });

  it('rejects reusing the current password', async () => {
    const { useCase, userRepository } = createUseCase({ newPasswordMatches: true });

    await expect(useCase.execute({
      userId: 'user-1', currentPassword: 'SamePass123', newPassword: 'SamePass123',
    })).rejects.toMatchObject({ code: 'VALIDATION_ERROR', httpStatus: 400 });

    expect(userRepository.updatePassword).not.toHaveBeenCalled();
  });
});
