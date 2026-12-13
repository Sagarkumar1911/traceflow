const AppError = require('../utils/AppError');

/**
 * Allows the request only if the authenticated user has one of the given roles.
 * Must run after `authenticate`. Usage: router.post('/', requireRole('admin'), handler)
 */
function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(AppError.forbidden());
    }
    return next();
  };
}

module.exports = { requireRole };
