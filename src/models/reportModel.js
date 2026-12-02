const pool = require('../db/pool');

async function salesReport(from, to) {
  const { rows } = await pool.query(
    'SELECT sales_date, orders_count, units_sold, revenue FROM store.fn_sales_report($1::date, $2::date)',
    [from, to]
  );
  return rows;
}

async function salesByProduct() {
  const { rows } = await pool.query(
    `SELECT product_id, product_name, category, orders_count, units_sold, revenue, cancelled_count
     FROM store.vw_sales_summary
     ORDER BY revenue DESC, product_name ASC`
  );
  return rows;
}

async function userActivity() {
  const { rows } = await pool.query(
    `SELECT user_id, name, email, role, is_deleted, order_count, total_spent, last_order_at, last_audit_at
     FROM store.vw_user_activity
     ORDER BY total_spent DESC, name ASC`
  );
  return rows;
}

module.exports = { salesReport, salesByProduct, userActivity };
