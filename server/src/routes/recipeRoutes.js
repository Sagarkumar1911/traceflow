const { Router } = require('express');
const controller = require('../controllers/recipeController');
const { authenticate } = require('../middleware/auth');
const { requireRole } = require('../middleware/role');
const { validate } = require('../middleware/validate');
const { idParam } = require('../validators/common');
const {
  createRecipeSchema,
  updateRecipeSchema,
  outputItemParam,
} = require('../validators/recipeValidators');

const router = Router();

router.use(authenticate);

router.get('/', controller.list);
router.get('/:outputItemId', validate({ params: outputItemParam }), controller.getByOutputItem);
router.post('/', requireRole('admin'), validate({ body: createRecipeSchema }), controller.create);
router.put(
  '/:id',
  requireRole('admin'),
  validate({ params: idParam, body: updateRecipeSchema }),
  controller.update,
);

module.exports = router;
