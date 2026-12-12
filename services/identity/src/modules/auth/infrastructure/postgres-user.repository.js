const { randomUUID } = require('node:crypto');
const { withTransaction } = require('../../../platform/db');
const { EmailTakenError } = require('../domain/errors');
const { User } = require('../domain/user');

const USER_COLUMNS = `
  id,
  name,
  email,
  password_hash,
  role,
  must_change_password
`;

class PostgresUserRepository {
  constructor(pool) {
    this.pool = pool;
  }

  async create(user, { correlationId } = {}) {
    try {
      return await withTransaction(this.pool, async (client) => {
        const { rows } = await client.query(
          `INSERT INTO users (name, email, password_hash, role, must_change_password)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING ${USER_COLUMNS}`,
          [
            user.name.value,
            user.email.value,
            user.passwordHash,
            user.role,
            user.mustChangePassword,
          ],
        );
        const created = this.toDomain(rows[0]);
        await client.query(
          `INSERT INTO outbox_events
             (id, aggregate_type, aggregate_id, event_type, version, payload, correlation_id)
           VALUES ($1, 'user', $2, 'UserRegistered', 1, $3::jsonb, $4)`,
          [
            randomUUID(),
            created.id,
            JSON.stringify({ userId: created.id, role: created.role }),
            correlationId || null,
          ],
        );
        return created;
      });
    } catch (error) {
      if (error.code === '23505') throw new EmailTakenError();
      throw error;
    }
  }

  async findByEmail(email) {
    const value = typeof email === 'string' ? email : email.value;
    const { rows } = await this.pool.query(
      `SELECT ${USER_COLUMNS} FROM users WHERE email = $1 LIMIT 1`,
      [value],
    );
    return rows[0] ? this.toDomain(rows[0]) : null;
  }

  async findById(id) {
    const { rows } = await this.pool.query(
      `SELECT ${USER_COLUMNS} FROM users WHERE id = $1 LIMIT 1`,
      [id],
    );
    return rows[0] ? this.toDomain(rows[0]) : null;
  }

  async promoteToAdmin(id, updatedAt) {
    const { rows } = await this.pool.query(
      `UPDATE users
       SET role = $2, must_change_password = true, updated_at = $3
       WHERE id = $1
       RETURNING ${USER_COLUMNS}`,
      [id, 'admin', updatedAt],
    );
    return rows[0] ? this.toDomain(rows[0]) : null;
  }

  async updatePassword(id, passwordHash, updatedAt) {
    const { rows } = await this.pool.query(
      `UPDATE users
       SET password_hash = $2, must_change_password = false, updated_at = $3
       WHERE id = $1
       RETURNING ${USER_COLUMNS}`,
      [id, passwordHash, updatedAt],
    );
    return rows[0] ? this.toDomain(rows[0]) : null;
  }

  toDomain(row) {
    return User.reconstitute({
      id: row.id,
      name: row.name,
      email: row.email,
      passwordHash: row.password_hash,
      role: row.role,
      mustChangePassword: row.must_change_password,
    });
  }
}

module.exports = { PostgresUserRepository };
