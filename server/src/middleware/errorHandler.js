const mongoose = require('mongoose');
const AppError = require('../utils/AppError');

// Turns errors from libraries into AppErrors with the right status code.
function toAppError(err) {
  if (err instanceof AppError) return err;

  if (err.name === 'TokenExpiredError')
    return AppError.unauthorized('Session expired, please log in again');
  if (err.name === 'JsonWebTokenError') return AppError.unauthorized('Invalid token');

  if (err instanceof mongoose.Error.CastError) {
    return AppError.badRequest(`Invalid value for ${err.path}`);
  }
  if (err instanceof mongoose.Error.ValidationError) {
    const errors = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    return AppError.badRequest('Validation failed', errors);
  }
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || err.keyValue || {})[0] || 'value';
    return AppError.conflict(`A record with this ${field} already exists`, [
      { field, message: 'Already exists' },
    ]);
  }
  // Malformed JSON body (thrown by express.json()).
  if (err.type === 'entity.parse.failed')
    return AppError.badRequest('Request body is not valid JSON');

  return null;
}

// 404 for any route that did not match.
function notFound(req, _res, next) {
  next(AppError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
}

// Express treats a middleware as an error handler only when it takes all four arguments.
function errorHandler(err, _req, res, _next) {
  const known = toAppError(err);

  if (!known) {
    // Unknown error: log it for us, send nothing internal to the client.
    console.error(err);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }

  const body = { success: false, message: known.message };
  if (known.errors) body.errors = known.errors;
  return res.status(known.statusCode).json(body);
}

module.exports = { errorHandler, notFound };
