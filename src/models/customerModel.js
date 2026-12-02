const pool = require('../db/pool');
const { withTransaction } = require('../db/transaction');

async function listCustomers() {
  const { rows } = await pool.query(
    `SELECT id, name, email, phone, address, is_deleted, created_at, updated_at
     FROM store.customers
     WHERE is_deleted = FALSE
     ORDER BY id ASC`
  );
  return rows;
}

async function getCustomerById(id) {
  const { rows } = await pool.query(
    `SELECT id, name, email, phone, address, is_deleted, created_at, updated_at
     FROM store.customers
     WHERE id = $1 AND is_deleted = FALSE`,
    [id]
  );
  return rows[0] || null;
}

async function createCustomer({ name, email, phone, address }, performedBy) {
  return withTransaction(performedBy, async (client) => {
    const { rows } = await client.query(
      `INSERT INTO store.customers (name, email, phone, address)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, email, phone, address, is_deleted, created_at, updated_at`,
      [name, email, phone || null, address || null]
    );
    return rows[0];
  });
}

async function updateCustomer(id, { name, email, phone, address }, performedBy) {
  return withTransaction(performedBy, async (client) => {
    const existing = await client.query(
      'SELECT id FROM store.customers WHERE id = $1 AND is_deleted = FALSE',
      [id]
    );
    if (existing.rowCount === 0) {
      const err = new Error('Customer not found.');
      err.code = 'P0002';
      throw err;
    }

    const fields = [];
    const values = [];
    let idx = 1;
    if (name !== undefined) { fields.push(`name = $${idx++}`); values.push(name); }
    if (email !== undefined) { fields.push(`email = $${idx++}`); values.push(email); }
    if (phone !== undefined) { fields.push(`phone = $${idx++}`); values.push(phone); }
    if (address !== undefined) { fields.push(`address = $${idx++}`); values.push(address); }

    if (fields.length === 0) {
      const { rows } = await client.query(
        `SELECT id, name, email, phone, address, is_deleted, created_at, updated_at
         FROM store.customers WHERE id = $1`,
        [id]
      );
      return rows[0];
    }

    values.push(id);
    const { rows } = await client.query(
      `UPDATE store.customers
       SET ${fields.join(', ')}
       WHERE id = $${idx} AND is_deleted = FALSE
       RETURNING id, name, email, phone, address, is_deleted, created_at, updated_at`,
      values
    );
    return rows[0] || null;
  });
}

async function softDeleteCustomer(id, performedBy) {
  return withTransaction(performedBy, async (client) => {
    const { rows } = await client.query(
      `UPDATE store.customers
       SET is_deleted = TRUE
       WHERE id = $1 AND is_deleted = FALSE
       RETURNING id, name, email, is_deleted`,
      [id]
    );
    if (rows.length === 0) {
      const err = new Error('Customer not found.');
      err.code = 'P0002';
      throw err;
    }
    return rows[0];
  });
}

module.exports = {
  listCustomers,
  getCustomerById,
  createCustomer,
  updateCustomer,
  softDeleteCustomer,
};
