const { Router } = require('express');
const controller = require('../controllers/userController');
const { authenticate } = require('../middleware/auth');
const { requireRole } = require('../middleware/role');
const { validate } = require('../middleware/validate');
const { idParam } = require('../validators/common');
const { createUserSchema, updateUserSchema } = require('../validators/userValidators');

const router = Router();

// Every user route is admin-only.
router.use(authenticate, requireRole('admin'));

router.post('/', validate({ body: createUserSchema }), controller.create);
router.get('/', controller.list);
router.patch('/:id', validate({ params: idParam, body: updateUserSchema }), controller.update);

module.exports = router;
