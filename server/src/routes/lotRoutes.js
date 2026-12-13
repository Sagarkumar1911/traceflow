const { Router } = require('express');
const controller = require('../controllers/lotController');
const { authenticate } = require('../middleware/auth');
const { requireRole } = require('../middleware/role');
const { validate } = require('../middleware/validate');
const { idParam } = require('../validators/common');
const {
  receiveLotSchema,
  listLotsQuery,
  lotCodeParam,
  blockLotSchema,
} = require('../validators/lotValidators');

const router = Router();

router.use(authenticate);

router.post(
  '/receive',
  requireRole('admin', 'operator'),
  validate({ body: receiveLotSchema }),
  controller.receive,
);
router.get('/', validate({ query: listLotsQuery }), controller.list);
router.get('/code/:lotCode', validate({ params: lotCodeParam }), controller.getByCode);
router.get('/:id/qr', validate({ params: idParam }), controller.qr);
router.patch(
  '/:id/block',
  requireRole('admin'),
  validate({ params: idParam, body: blockLotSchema }),
  controller.block,
);
router.patch(
  '/:id/unblock',
  requireRole('admin'),
  validate({ params: idParam, body: blockLotSchema }),
  controller.unblock,
);

module.exports = router;
