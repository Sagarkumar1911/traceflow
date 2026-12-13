const jwt = require('jsonwebtoken');
const env = require('../config/env');

// The token carries only the user id (sub) and role. It is signed, not encrypted,
// so nothing secret goes in it.
function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN,
  });
}

// Throws JsonWebTokenError or TokenExpiredError; the error handler maps both to 401.
function verifyToken(token) {
  return jwt.verify(token, env.JWT_SECRET);
}

module.exports = { signToken, verifyToken };
