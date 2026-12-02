const pool = require('../db/pool');
const { withTransaction } = require('../db/transaction');

async function listOrders({ userId, role }) {
  if (role === 'admin') {
    const { rows } = await pool.query(
      `SELECT order_id, created_at, updated_at, status, payment_method, quantity, total_price,
              user_id, user_name, user_email, product_id, product_name, product_category, order_meta
       FROM store.vw_order_details
       ORDER BY created_at DESC, order_id DESC`
    );
    return rows;
  }

  const { rows } = await pool.query(
    `SELECT order_id, created_at, updated_at, status, payment_method, quantity, total_price,
            user_id, user_name, user_email, product_id, product_name, product_category, order_meta
     FROM store.vw_order_details
     WHERE user_id = $1
     ORDER BY created_at DESC, order_id DESC`,
    [userId]
  );
  return rows;
}

async function getOrderById(id, { userId, role }) {
  const params = [id];
  let sql = `
    SELECT order_id, created_at, updated_at, status, payment_method, quantity, total_price,
           user_id, user_name, user_email, product_id, product_name, product_category, order_meta
    FROM store.vw_order_details
    WHERE order_id = $1`;

  if (role !== 'admin') {
    sql += ' AND user_id = $2';
    params.push(userId);
  }

  const { rows } = await pool.query(sql, params);
  return rows[0] || null;
}

async function placeOrder({ userId, productId, quantity, paymentMethod }) {
  return withTransaction(userId, async (client) => {
    const { rows } = await client.query(
      `CALL store.sp_place_order($1::int, $2::int, $3::int, $4::varchar, NULL::int, NULL::int)`,
      [userId, productId, quantity, paymentMethod]
    );
    const out = rows[0] || {};
    const orderId = out.p_order_id;
    const stockRemaining = out.p_stock_remaining;

    const orderRes = await client.query(
      `SELECT order_id, created_at, updated_at, status, payment_method, quantity, total_price,
              user_id, user_name, user_email, product_id, product_name, product_category, order_meta
       FROM store.vw_order_details
       WHERE order_id = $1`,
      [orderId]
    );

    return { order: orderRes.rows[0], stock_remaining: stockRemaining };
  });
}

async function updateOrderStatus(orderId, status, performedBy) {
  return withTransaction(performedBy, async (client) => {
    const { rows } = await client.query(
      `CALL store.sp_update_order_status($1::int, $2::varchar, NULL::int)`,
      [orderId, status]
    );
    const stockRestored = rows[0]?.p_stock_restored ?? 0;

    const orderRes = await client.query(
      `SELECT order_id, created_at, updated_at, status, payment_method, quantity, total_price,
              user_id, user_name, user_email, product_id, product_name, product_category, order_meta
       FROM store.vw_order_details
       WHERE order_id = $1`,
      [orderId]
    );

    return { order: orderRes.rows[0] || null, stock_restored: stockRestored };
  });
}

async function softDeleteOrder(orderId, performedBy) {
  return withTransaction(performedBy, async (client) => {
    const { rows } = await client.query(
      `CALL store.sp_soft_delete_order($1::int, NULL::int)`,
      [orderId]
    );
    const stockRestored = rows[0]?.p_stock_restored ?? 0;
    return { order_id: orderId, stock_restored: stockRestored };
  });
}

module.exports = {
  listOrders,
  getOrderById,
  placeOrder,
  updateOrderStatus,
  softDeleteOrder,
};
