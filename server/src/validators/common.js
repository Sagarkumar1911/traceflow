const { z } = require('zod');
const { roundQty } = require('../utils/quantity');

// A missing field gets a plain message instead of "Invalid input: expected string, received undefined".
z.config({
  customError: (issue) => (issue.input === undefined ? 'This field is required' : undefined),
});

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Must be a valid id');

const idParam = z.object({ id: objectId });

// Quantities: positive, finite, and at most 6 decimal places (see utils/quantity.js).
const positiveQty = z
  .number({ error: 'Must be a number' })
  .positive('Must be greater than 0')
  .max(1e9, 'Too large')
  .refine((n) => Math.abs(n - roundQty(n)) < 1e-9, { message: 'At most 6 decimal places' });

// Query-string booleans arrive as text.
const queryBoolean = z.enum(['true', 'false']).transform((v) => v === 'true');

const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};

module.exports = { z, objectId, idParam, positiveQty, queryBoolean, pagination };
