const orderModel = require('../models/orderModel');

async function listOrders(req, res) {
  const orders = await orderModel.listOrders({ userId: req.user.id, role: req.user.role });
  return res.status(200).json(orders);
}

async function getOrder(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ message: 'Invalid order id.' });

  const order = await orderModel.getOrderById(id, { userId: req.user.id, role: req.user.role });
  if (!order) return res.status(404).json({ message: 'Order not found.' });
  return res.status(200).json(order);
}

async function placeOrder(req, res) {
  const { product_id, quantity, payment_method } = req.body || {};
  const productId = Number(product_id);
  const qty = Number(quantity);

  if (!Number.isInteger(productId) || !Number.isInteger(qty)) {
    return res.status(400).json({ message: 'product_id and quantity are required.' });
  }

  const result = await orderModel.placeOrder({
    userId: req.user.id,
    productId,
    quantity: qty,
    paymentMethod: payment_method || 'cash',
  });

  return res.status(201).json({
    message: 'Order created.',
    order: result.order,
    stock_remaining: result.stock_remaining,
  });
}

async function updateOrderStatus(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ message: 'Invalid order id.' });

  const { status } = req.body || {};
  if (!status) return res.status(400).json({ message: 'Status is required.' });

  const result = await orderModel.updateOrderStatus(id, status, req.user.id);

  const response = {
    message: `Order status updated to "${String(status).toLowerCase()}".`,
    order: result.order,
  };
  if (String(status).toLowerCase() === 'cancelled') {
    response.stock_restored = result.stock_restored;
  }
  return res.status(200).json(response);
}

async function deleteOrder(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ message: 'Invalid order id.' });

  const result = await orderModel.softDeleteOrder(id, req.user.id);
  return res.status(200).json({
    message: 'Order deleted.',
    order_id: result.order_id,
    stock_restored: result.stock_restored,
  });
}

module.exports = { listOrders, getOrder, placeOrder, updateOrderStatus, deleteOrder };
