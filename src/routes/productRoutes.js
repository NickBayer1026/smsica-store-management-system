const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const auth = require('../middleware/auth');
const rbac = require('../middleware/rbac');
const productController = require('../controllers/productController');

const router = express.Router();

router.use(auth);

// Must be registered before /:id (proposal Section 8.1 note)
router.get('/low-stock', rbac('admin'), asyncHandler(productController.listLowStock));

router.get('/', asyncHandler(productController.listProducts));
router.get('/:id/availability', asyncHandler(productController.checkAvailability));
router.get('/:id', asyncHandler(productController.getProduct));
router.post('/', rbac('admin'), asyncHandler(productController.createProduct));
router.put('/:id', rbac('admin'), asyncHandler(productController.updateProduct));
router.delete('/:id', rbac('admin'), asyncHandler(productController.deleteProduct));
router.post('/:id/restock', rbac('admin'), asyncHandler(productController.restockProduct));

module.exports = router;
