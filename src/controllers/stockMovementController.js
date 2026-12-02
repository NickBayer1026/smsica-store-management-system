const stockMovementModel = require('../models/stockMovementModel');

async function listStockMovements(req, res) {
  const { product_id } = req.query;
  const productId = product_id ? Number(product_id) : undefined;
  const rows = await stockMovementModel.listStockMovements({ productId });
  return res.status(200).json(rows);
}

module.exports = { listStockMovements };
