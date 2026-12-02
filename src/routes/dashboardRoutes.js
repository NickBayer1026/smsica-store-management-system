const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const auth = require('../middleware/auth');
const rbac = require('../middleware/rbac');
const dashboardController = require('../controllers/dashboardController');

const router = express.Router();

router.use(auth, rbac('admin'));
router.get('/', asyncHandler(dashboardController.getDashboard));

module.exports = router;
