const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const auth = require('../middleware/auth');
const rbac = require('../middleware/rbac');
const reportController = require('../controllers/reportController');

const router = express.Router();

router.use(auth, rbac('admin'));

router.get('/sales', asyncHandler(reportController.salesReport));
router.get('/products', asyncHandler(reportController.salesByProduct));
router.get('/users', asyncHandler(reportController.userActivity));

module.exports = router;
