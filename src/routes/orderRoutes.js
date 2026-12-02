const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const auth = require('../middleware/auth');
const rbac = require('../middleware/rbac');
const orderController = require('../controllers/orderController');

const router = express.Router();

router.use(auth);

router.get('/', asyncHandler(orderController.listOrders));
router.get('/:id', asyncHandler(orderController.getOrder));
router.post('/', rbac('user'), asyncHandler(orderController.placeOrder));
router.patch('/:id/status', rbac('admin'), asyncHandler(orderController.updateOrderStatus));
router.delete('/:id', rbac('admin'), asyncHandler(orderController.deleteOrder));

module.exports = router;
