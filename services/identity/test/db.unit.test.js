const { withTransaction } = require('../src/platform/db');
const { buildContainer } = require('../src/container');

function createPool() {
  const client = {
    query: jest.fn().mockResolvedValue({ rows: [] }),
    release: jest.fn(),
  };

  return {
    client,
    pool: { connect: jest.fn().mockResolvedValue(client) },
  };
}

describe('withTransaction', () => {
  it('commits the transaction and releases the client when the callback succeeds', async () => {
    const { pool, client } = createPool();
    const value = await withTransaction(pool, async (transactionClient) => {
      expect(transactionClient).toBe(client);
      return 'created';
    });

    expect(value).toBe('created');
    expect(client.query.mock.calls.map(([sql]) => sql)).toEqual(['BEGIN', 'COMMIT']);
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  it('rolls back and releases the client when the callback throws', async () => {
    const { pool, client } = createPool();
    const failure = new Error('write failed');

    await expect(withTransaction(pool, async () => { throw failure; })).rejects.toBe(failure);

    expect(client.query.mock.calls.map(([sql]) => sql)).toEqual(['BEGIN', 'ROLLBACK']);
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  it('releases the client even when COMMIT fails and attempts a rollback', async () => {
    const { pool, client } = createPool();
    client.query.mockImplementation(async (sql) => {
      if (sql === 'COMMIT') throw new Error('commit failed');
      return { rows: [] };
    });

    await expect(withTransaction(pool, async () => 'value')).rejects.toThrow('commit failed');

    expect(client.query.mock.calls.map(([sql]) => sql)).toEqual([
      'BEGIN',
      'COMMIT',
      'ROLLBACK',
    ]);
    expect(client.release).toHaveBeenCalledTimes(1);
  });
});

describe('buildContainer', () => {
  it('wires the Identity registration use case and auth router', () => {
    const dependencies = {
      config: {
        port: 4101,
        jwtSecret: 'identity-test-secret-not-for-production',
        jwtIssuer: 'identity.test',
        jwtAudience: 'event-ticket.test',
        jwtExpiresIn: '30m',
      },
      logger: { info: jest.fn() },
      pool: { query: jest.fn().mockResolvedValue({ rows: [{ '?column?': 1 }] }) },
      clock: { now: jest.fn(() => new Date('2026-01-01T00:00:00.000Z')) },
      passwordHasher: { hash: jest.fn(), verify: jest.fn() },
    };

    const container = buildContainer(dependencies);

    expect(container.config).toBe(dependencies.config);
    expect(container.logger).toBe(dependencies.logger);
    expect(container.pool).toBe(dependencies.pool);
    expect(container.clock).toBe(dependencies.clock);
    expect(container.repositories.users).toBeDefined();
    expect(container.useCases.registerUser).toBeDefined();
    expect(container.useCases.login).toBeDefined();
    expect(container.useCases.changePassword).toBeDefined();
    expect(container.useCases.provisionAdmin).toBeDefined();
    expect(container.tokenService).toBeDefined();
    expect(container.routers.auth).toBeDefined();
    expect(container.readinessChecks).toHaveLength(1);
  });

  it('wires a readiness check to the Identity-owned pool', async () => {
    const pool = { query: jest.fn().mockResolvedValue({ rows: [] }) };
    const container = buildContainer({
      config: {
        jwtSecret: 'identity-test-secret-not-for-production',
        jwtIssuer: 'identity.test',
        jwtAudience: 'event-ticket.test',
        jwtExpiresIn: '30m',
      },
      logger: {},
      pool,
      clock: { now: () => new Date('2026-01-01T00:00:00.000Z') },
    });

    await container.readinessChecks[0].check();

    expect(pool.query).toHaveBeenCalledWith('SELECT 1');
  });
});
