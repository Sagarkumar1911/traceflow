const { Router } = require('express');
const controller = require('../controllers/traceController');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { lotCodeParam } = require('../validators/lotValidators');

const router = Router();

router.use(authenticate);

router.get('/:lotCode/backward', validate({ params: lotCodeParam }), controller.backward);
router.get('/:lotCode/forward', validate({ params: lotCodeParam }), controller.forward);

module.exports = router;
