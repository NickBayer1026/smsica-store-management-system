const pool = require('../db/pool');

async function listStockMovements({ productId } = {}) {
  const values = [];
  let where = '';
  if (productId) {
    where = 'WHERE sm.product_id = $1';
    values.push(productId);
  }

  const { rows } = await pool.query(
    `SELECT sm.id, sm.product_id, p.name AS product_name, sm.order_id, sm.change_qty,
            sm.stock_before, sm.stock_after, sm.reason, sm.performed_by, sm.created_at
     FROM store.stock_movements sm
     JOIN store.products p ON p.id = sm.product_id
     ${where}
     ORDER BY sm.created_at DESC, sm.id DESC
     LIMIT 200`,
    values
  );
  return rows;
}

module.exports = { listStockMovements };
