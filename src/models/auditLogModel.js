const pool = require('../db/pool');

async function listAuditLogs({ table, action, userId } = {}) {
  const conditions = [];
  const values = [];
  let idx = 1;

  if (table) { conditions.push(`table_name = $${idx++}`); values.push(table); }
  if (action) { conditions.push(`action = $${idx++}`); values.push(action.toUpperCase()); }
  if (userId) { conditions.push(`performed_by = $${idx++}`); values.push(userId); }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await pool.query(
    `SELECT id, performed_at, performed_by, performed_by_name, table_name, record_id, action, changed_fields, old_data, new_data, db_user
     FROM store.vw_audit_trail
     ${where}
     ORDER BY performed_at DESC, id DESC
     LIMIT 200`,
    values
  );
  return rows;
}

module.exports = { listAuditLogs };
