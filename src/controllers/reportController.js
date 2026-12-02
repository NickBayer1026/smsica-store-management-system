const reportModel = require('../models/reportModel');

async function salesReport(req, res) {
  const { from, to } = req.query;
  if (!from || !to) {
    return res.status(400).json({ message: 'Query parameters "from" and "to" are required (YYYY-MM-DD).' });
  }
  const rows = await reportModel.salesReport(from, to);
  return res.status(200).json(rows);
}

async function salesByProduct(req, res) {
  const rows = await reportModel.salesByProduct();
  return res.status(200).json(rows);
}

async function userActivity(req, res) {
  const rows = await reportModel.userActivity();
  return res.status(200).json(rows);
}

module.exports = { salesReport, salesByProduct, userActivity };
