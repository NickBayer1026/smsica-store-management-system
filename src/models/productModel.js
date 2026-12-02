const pool = require('../db/pool');
const { withTransaction } = require('../db/transaction');

async function listProducts({ category } = {}) {
  if (category) {
    const { rows } = await pool.query(
      `SELECT id, name, price, stock, reorder_level, metadata, is_deleted, created_at, updated_at
       FROM store.products
       WHERE is_deleted = FALSE
         AND metadata @> $1::jsonb
       ORDER BY id ASC`,
      [JSON.stringify({ category })]
    );
    return rows;
  }

  const { rows } = await pool.query(
    `SELECT id, name, price, stock, reorder_level, metadata, is_deleted, created_at, updated_at
     FROM store.products
     WHERE is_deleted = FALSE
     ORDER BY id ASC`
  );
  return rows;
}

async function getProductById(id) {
  const { rows } = await pool.query(
    `SELECT id, name, price, stock, reorder_level, metadata, is_deleted, created_at, updated_at
     FROM store.products
     WHERE id = $1 AND is_deleted = FALSE`,
    [id]
  );
  return rows[0] || null;
}

async function createProduct({ name, price, stock = 0, reorder_level = 10, metadata = {} }, performedBy) {
  return withTransaction(performedBy, async (client) => {
    const { rows } = await client.query(
      `INSERT INTO store.products (name, price, stock, reorder_level, metadata)
       VALUES ($1, $2, $3, $4, $5::jsonb)
       RETURNING id, name, price, stock, reorder_level, metadata, is_deleted, created_at, updated_at`,
      [name, price, stock, reorder_level, JSON.stringify(metadata || {})]
    );
    return rows[0];
  });
}

async function updateProduct(id, { name, price, stock, reorder_level, metadata }, performedBy) {
  return withTransaction(performedBy, async (client) => {
    const existing = await client.query(
      'SELECT id FROM store.products WHERE id = $1 AND is_deleted = FALSE',
      [id]
    );
    if (existing.rowCount === 0) {
      const err = new Error('Product not found.');
      err.code = 'P0002';
      throw err;
    }

    const fields = [];
    const values = [];
    let idx = 1;
    if (name !== undefined) { fields.push(`name = $${idx++}`); values.push(name); }
    if (price !== undefined) { fields.push(`price = $${idx++}`); values.push(price); }
    if (stock !== undefined) { fields.push(`stock = $${idx++}`); values.push(stock); }
    if (reorder_level !== undefined) { fields.push(`reorder_level = $${idx++}`); values.push(reorder_level); }
    if (metadata !== undefined) { fields.push(`metadata = $${idx++}::jsonb`); values.push(JSON.stringify(metadata)); }

    if (fields.length === 0) {
      const { rows } = await client.query(
        `SELECT id, name, price, stock, reorder_level, metadata, is_deleted, created_at, updated_at
         FROM store.products WHERE id = $1`,
        [id]
      );
      return rows[0];
    }

    values.push(id);
    const { rows } = await client.query(
      `UPDATE store.products
       SET ${fields.join(', ')}
       WHERE id = $${idx} AND is_deleted = FALSE
       RETURNING id, name, price, stock, reorder_level, metadata, is_deleted, created_at, updated_at`,
      values
    );
    return rows[0] || null;
  });
}

async function softDeleteProduct(id, performedBy) {
  return withTransaction(performedBy, async (client) => {
    const { rows } = await client.query(
      `UPDATE store.products
       SET is_deleted = TRUE
       WHERE id = $1 AND is_deleted = FALSE
       RETURNING id, name, is_deleted`,
      [id]
    );
    if (rows.length === 0) {
      const err = new Error('Product not found.');
      err.code = 'P0002';
      throw err;
    }
    return rows[0];
  });
}

async function restockProduct(id, quantity, performedBy) {
  return withTransaction(performedBy, async (client) => {
    const { rows } = await client.query(
      'CALL store.sp_restock_product($1::int, $2::int, NULL::int)',
      [id, quantity]
    );
    const newStock = rows[0]?.p_new_stock;
    return { product_id: id, stock: newStock };
  });
}

async function checkAvailability(id, quantity) {
  const { rows } = await pool.query(
    'SELECT store.fn_check_stock($1::int, $2::int) AS available',
    [id, quantity]
  );
  return rows[0]?.available === true;
}

async function listLowStock() {
  const { rows } = await pool.query(
    `SELECT id, name, stock, reorder_level, stock_status, price, metadata
     FROM store.vw_low_stock
     ORDER BY stock ASC, name ASC`
  );
  return rows;
}

module.exports = {
  listProducts,
  getProductById,
  createProduct,
  updateProduct,
  softDeleteProduct,
  restockProduct,
  checkAvailability,
  listLowStock,
};
