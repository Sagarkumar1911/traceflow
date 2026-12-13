const { Router } = require('express');
const controller = require('../controllers/reportController');
const { authenticate } = require('../middleware/auth');
const { requireRole } = require('../middleware/role');

const router = Router();

// This router is mounted at /api itself, so authenticate is attached per route.
// A router.use(authenticate) here would also catch every unknown /api path
// and answer 401 instead of 404.
router.get('/dashboard/summary', authenticate, controller.dashboard);
router.get('/reconciliation', authenticate, requireRole('admin'), controller.reconciliation);

module.exports = router;
