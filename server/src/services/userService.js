const { User } = require('../models');
const AppError = require('../utils/AppError');

async function createUser({ name, email, password, role }) {
  const passwordHash = await User.hashPassword(password);
  // A duplicate email hits the unique index; the error handler turns that into 409.
  const user = await User.create({ name, email, passwordHash, role });
  return user;
}

function listUsers() {
  return User.find().sort({ createdAt: -1 });
}

async function updateUser(id, changes, actingUser) {
  const isSelf = actingUser._id.equals(id);
  if (isSelf && changes.isActive === false) {
    throw AppError.badRequest('You cannot deactivate your own account');
  }
  if (isSelf && changes.role && changes.role !== 'admin') {
    throw AppError.badRequest('You cannot remove your own admin role');
  }

  const user = await User.findByIdAndUpdate(id, changes, {
    returnDocument: 'after',
    runValidators: true,
  });
  if (!user) throw AppError.notFound('User not found');
  return user;
}

module.exports = { createUser, listUsers, updateUser };
