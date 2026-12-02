const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const auth = require('../middleware/auth');
const rbac = require('../middleware/rbac');
const customerController = require('../controllers/customerController');

const router = express.Router();

// All customer endpoints admin-only (proposal Section 8.1 note)
router.use(auth, rbac('admin'));

router.get('/', asyncHandler(customerController.listCustomers));
router.get('/:id', asyncHandler(customerController.getCustomer));
router.post('/', asyncHandler(customerController.createCustomer));
router.put('/:id', asyncHandler(customerController.updateCustomer));
router.delete('/:id', asyncHandler(customerController.deleteCustomer));

module.exports = router;
