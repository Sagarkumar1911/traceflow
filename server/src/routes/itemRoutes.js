const { Router } = require('express');
const controller = require('../controllers/itemController');
const { authenticate } = require('../middleware/auth');
const { requireRole } = require('../middleware/role');
const { validate } = require('../middleware/validate');
const { idParam } = require('../validators/common');
const {
  createItemSchema,
  updateItemSchema,
  listItemsQuery,
} = require('../validators/itemValidators');

const router = Router();

router.use(authenticate);

router.get('/', validate({ query: listItemsQuery }), controller.list);
router.post('/', requireRole('admin'), validate({ body: createItemSchema }), controller.create);
router.patch(
  '/:id',
  requireRole('admin'),
  validate({ params: idParam, body: updateItemSchema }),
  controller.update,
);

module.exports = router;
