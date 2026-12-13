const { withTransaction } = require('../../../platform/db');
const { User } = require('../domain/user');
const { UnauthenticatedError } = require('../domain/errors');

class PostgresSessionRepository {
  constructor(pool) {
    this.pool = pool;
  }

  async start({ digest, previous, user, expiresAt, now }) {
    await withTransaction(this.pool, async (client) => {
      // Lock the verified credential snapshot until the session is visible to revocation.
      const result = await client.query(
        `INSERT INTO browser_sessions (session_hash, user_id, expires_at)
         SELECT $1, id, $2 FROM users
         WHERE id = $3 AND password_hash = $4 AND role = $5 AND must_change_password = $6
         FOR SHARE`,
        [digest, expiresAt, user.id, user.passwordHash, user.role, user.mustChangePassword],
      );
      if (!result.rowCount) throw new UnauthenticatedError();
      await client.query(
        'DELETE FROM browser_sessions WHERE expires_at <= $1 OR session_hash = $2',
        [now, previous],
      );
    });
  }

  async findActive(digest, now) {
    const { rows } = await this.pool.query(
      `SELECT s.expires_at, u.id, u.name, u.email, u.role, u.must_change_password
       FROM browser_sessions s JOIN users u ON u.id = s.user_id
       WHERE s.session_hash = $1 AND s.expires_at > $2`,
      [digest, now],
    );
    const row = rows[0];
    if (!row) return null;
    return {
      expiresAt: row.expires_at,
      user: User.reconstitute({ ...row, mustChangePassword: row.must_change_password }),
    };
  }

  async revoke(digest) {
    await this.pool.query('DELETE FROM browser_sessions WHERE session_hash = $1', [digest]);
  }
}

module.exports = { PostgresSessionRepository };
