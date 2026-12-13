const { Router } = require('express');

const router = Router();

router.get('/health', (_req, res) => res.json({ success: true, data: { status: 'ok' } }));

router.use('/auth', require('./authRoutes'));
router.use('/users', require('./userRoutes'));
router.use('/items', require('./itemRoutes'));
router.use('/recipes', require('./recipeRoutes'));
router.use('/lots', require('./lotRoutes'));
router.use('/production', require('./productionRoutes'));
router.use('/trace', require('./traceRoutes'));
router.use('/', require('./reportRoutes')); // /dashboard/summary and /reconciliation

module.exports = router;
