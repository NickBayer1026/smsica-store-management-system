const auditLogModel = require('../models/auditLogModel');

async function listAuditLogs(req, res) {
  const { table, action, user_id } = req.query;
  const userId = user_id ? Number(user_id) : undefined;
  const rows = await auditLogModel.listAuditLogs({ table, action, userId });
  return res.status(200).json(rows);
}

module.exports = { listAuditLogs };
