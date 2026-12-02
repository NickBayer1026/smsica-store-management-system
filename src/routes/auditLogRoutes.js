const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const auth = require('../middleware/auth');
const rbac = require('../middleware/rbac');
const auditLogController = require('../controllers/auditLogController');

const router = express.Router();

router.use(auth, rbac('admin'));
router.get('/', asyncHandler(auditLogController.listAuditLogs));

module.exports = router;
