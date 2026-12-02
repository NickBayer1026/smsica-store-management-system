const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const auth = require('../middleware/auth');
const rbac = require('../middleware/rbac');
const stockMovementController = require('../controllers/stockMovementController');

const router = express.Router();

router.use(auth, rbac('admin'));
router.get('/', asyncHandler(stockMovementController.listStockMovements));

module.exports = router;
