const { Router } = require('express');
const controller = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { loginSchema } = require('../validators/authValidators');

const router = Router();

router.post('/login', validate({ body: loginSchema }), controller.login);
router.get('/me', authenticate, controller.me);

module.exports = router;
