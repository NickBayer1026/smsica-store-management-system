const pool = require('../db/pool');
const { withTransaction } = require('../db/transaction');

async function authenticate(email, password) {
  const { rows } = await pool.query(
    'SELECT id, name, email, role, profile FROM store.fn_authenticate_user($1, $2)',
    [email, password]
  );
  return rows[0] || null;
}

async function registerUser({ name, email, password, role = 'user', profile = {} }, performedBy = null) {
  return withTransaction(performedBy, async (client) => {
    const { rows } = await client.query(
      `CALL store.sp_register_user($1::varchar, $2::varchar, $3::text, $4::varchar, $5::jsonb, NULL::int)`,
      [name, email, password, role, JSON.stringify(profile)]
    );
    const userId = rows[0]?.p_user_id;
    const userRes = await client.query(
      `SELECT id, name, email, role, profile, is_deleted, created_at, updated_at
       FROM store.users WHERE id = $1`,
      [userId]
    );
    return userRes.rows[0];
  });
}

async function getById(id) {
  const { rows } = await pool.query(
    `SELECT id, name, email, role, profile, is_deleted, created_at, updated_at
     FROM store.users
     WHERE id = $1 AND is_deleted = FALSE`,
    [id]
  );
  return rows[0] || null;
}

async function listUsers() {
  const { rows } = await pool.query(
    `SELECT id, name, email, role, profile, is_deleted, created_at, updated_at
     FROM store.users
     WHERE is_deleted = FALSE
     ORDER BY id ASC`
  );
  return rows;
}

async function createUserByAdmin({ name, email, password, role = 'user', profile = {} }, adminId) {
  return registerUser({ name, email, password, role, profile }, adminId);
}

async function updateUser(id, { name, email, password, role, profile }, performedBy) {
  return withTransaction(performedBy, async (client) => {
    const existing = await client.query(
      'SELECT id FROM store.users WHERE id = $1 AND is_deleted = FALSE',
      [id]
    );
    if (existing.rowCount === 0) {
      const err = new Error('User not found.');
      err.code = 'P0002';
      throw err;
    }

    const fields = [];
    const values = [];
    let idx = 1;

    if (name !== undefined) { fields.push(`name = $${idx++}`); values.push(name); }
    if (email !== undefined) { fields.push(`email = lower($${idx++})`); values.push(email); }
    if (role !== undefined) { fields.push(`role = $${idx++}`); values.push(role); }
    if (profile !== undefined) { fields.push(`profile = $${idx++}::jsonb`); values.push(JSON.stringify(profile)); }
    if (password !== undefined && password !== '') {
      fields.push(`password = crypt($${idx++}, gen_salt('bf'))`);
      values.push(password);
    }

    if (fields.length === 0) {
      const { rows } = await client.query(
        `SELECT id, name, email, role, profile, is_deleted, created_at, updated_at
         FROM store.users WHERE id = $1`,
        [id]
      );
      return rows[0];
    }

    values.push(id);
    const { rows } = await client.query(
      `UPDATE store.users
       SET ${fields.join(', ')}
       WHERE id = $${idx} AND is_deleted = FALSE
       RETURNING id, name, email, role, profile, is_deleted, created_at, updated_at`,
      values
    );
    return rows[0] || null;
  });
}

async function softDeleteUser(id, performedBy) {
  return withTransaction(performedBy, async (client) => {
    const { rows } = await client.query(
      `UPDATE store.users
       SET is_deleted = TRUE
       WHERE id = $1 AND is_deleted = FALSE
       RETURNING id, name, email, role, is_deleted`,
      [id]
    );
    if (rows.length === 0) {
      const err = new Error('User not found.');
      err.code = 'P0002';
      throw err;
    }
    return rows[0];
  });
}

module.exports = {
  authenticate,
  registerUser,
  getById,
  listUsers,
  createUserByAdmin,
  updateUser,
  softDeleteUser,
};
