const bcrypt = require('bcryptjs');
const { User } = require('../models');
const AppError = require('../utils/AppError');
const { signToken } = require('../utils/token');

// Compared against when the email is unknown, so a wrong email and a wrong password
// take about the same time and cannot be told apart.
const DUMMY_HASH = bcrypt.hashSync('timing-safe-placeholder', 10);

async function login(email, password) {
  const user = await User.findOne({ email }).select('+passwordHash');
  const passwordOk = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);

  if (!user || !passwordOk) {
    throw AppError.unauthorized('Invalid email or password');
  }
  if (!user.isActive) {
    throw AppError.forbidden('This account is deactivated. Contact an administrator.');
  }

  return { token: signToken(user), user: user.toJSON() };
}

module.exports = { login };
