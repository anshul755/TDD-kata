const { closeTestPool, getTestPool, resetDb } = require('./helpers/db');

describe('Identity users migration', () => {
  let pool;

  beforeAll(() => {
    pool = getTestPool();
  });

  beforeEach(async () => {
    await resetDb(pool);
  });

  afterAll(async () => {
    await closeTestPool();
  });

  it('rejects a duplicate normalized email', async () => {
    const email = 'customer@example.test';
    await pool.query(
      'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)',
      ['Customer One', email, 'hash-one'],
    );

    await expect(
      pool.query(
        'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)',
        ['Customer Two', email, 'hash-two'],
      ),
    ).rejects.toMatchObject({ code: '23505' });
  });

  it('rejects roles outside customer and admin', async () => {
    await expect(
      pool.query(
        'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4)',
        ['Customer', 'customer@example.test', 'hash', 'superadmin'],
      ),
    ).rejects.toMatchObject({ code: '23514' });
  });
});
