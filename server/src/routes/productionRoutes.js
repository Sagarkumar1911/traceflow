const { Router } = require('express');
const controller = require('../controllers/productionController');
const { authenticate } = require('../middleware/auth');
const { requireRole } = require('../middleware/role');
const { validate } = require('../middleware/validate');
const { previewSchema, produceSchema } = require('../validators/productionValidators');

const router = Router();

router.use(authenticate, requireRole('admin', 'operator'));

router.post('/preview', validate({ body: previewSchema }), controller.preview);
router.post('/', validate({ body: produceSchema }), controller.produce);

module.exports = router;
