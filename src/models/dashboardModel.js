const pool = require('../db/pool');

async function getDashboard() {
  const [users, products, orders, revenue, lowStock] = await Promise.all([
    pool.query('SELECT COUNT(*)::int AS count FROM store.users WHERE is_deleted = FALSE'),
    pool.query('SELECT COUNT(*)::int AS count FROM store.products WHERE is_deleted = FALSE'),
    pool.query("SELECT COUNT(*)::int AS count FROM store.orders WHERE is_deleted = FALSE AND status <> 'cancelled'"),
    pool.query("SELECT COALESCE(SUM(total_price), 0)::numeric(12,2) AS revenue FROM store.orders WHERE is_deleted = FALSE AND status <> 'cancelled'"),
    pool.query('SELECT COUNT(*)::int AS count FROM store.vw_low_stock'),
  ]);

  return {
    active_users: users.rows[0].count,
    products: products.rows[0].count,
    orders_not_cancelled: orders.rows[0].count,
    revenue: revenue.rows[0].revenue,
    low_stock_items: lowStock.rows[0].count,
  };
}

module.exports = { getDashboard };
