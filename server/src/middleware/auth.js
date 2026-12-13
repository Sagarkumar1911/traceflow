const { User } = require('../models');
const AppError = require('../utils/AppError');
const { verifyToken } = require('../utils/token');

/**
 * Requires a valid "Authorization: Bearer <token>" header.
 * The token only proves who the caller is; the user is re-loaded from the database on
 * every request so a deactivated user or a changed role takes effect immediately.
 */
async function authenticate(req, _res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw AppError.unauthorized('Missing or malformed Authorization header');
  }

  const payload = verifyToken(token);

  const user = await User.findById(payload.sub);
  if (!user || !user.isActive) {
    throw AppError.unauthorized('User no longer exists or is deactivated');
  }

  req.user = user;
  next();
}

module.exports = { authenticate };
