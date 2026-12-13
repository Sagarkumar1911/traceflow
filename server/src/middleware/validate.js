const AppError = require('../utils/AppError');

/**
 * Validates req.body, req.params and req.query with Zod schemas.
 * On success the parsed (typed, trimmed, defaulted) values are stored on `req.valid`,
 * so controllers never read unvalidated input. On failure it returns 400 with one
 * entry per bad field: [{ field: 'quantity', message: 'Must be greater than 0' }].
 *
 * Usage: validate({ body: createItemSchema, params: idParamSchema })
 */
function validate(schemas) {
  return (req, _res, next) => {
    const valid = {};
    const errors = [];

    for (const source of ['params', 'query', 'body']) {
      const schema = schemas[source];
      if (!schema) continue;
      const result = schema.safeParse(req[source] ?? {});
      if (result.success) {
        valid[source] = result.data;
      } else {
        for (const issue of result.error.issues) {
          errors.push({ field: issue.path.join('.') || source, message: issue.message });
        }
      }
    }

    if (errors.length > 0) {
      return next(AppError.badRequest('Validation failed', errors));
    }
    req.valid = valid;
    return next();
  };
}

module.exports = { validate };
