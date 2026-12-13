const { z, queryBoolean } = require('./common');
const { ITEM_TYPES, UNITS } = require('../config/constants');

const createItemSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9][A-Z0-9-]{1,29}$/, 'Use 2-30 letters, digits or dashes'),
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  type: z.enum(ITEM_TYPES),
  unit: z.enum(UNITS),
});

// code and type are deliberately not editable: recipes and lots depend on them.
const updateItemSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    unit: z.enum(UNITS).optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((body) => Object.keys(body).length > 0, { message: 'Nothing to update' });

const listItemsQuery = z.object({
  type: z.enum(ITEM_TYPES).optional(),
  active: queryBoolean.optional(),
});

module.exports = { createItemSchema, updateItemSchema, listItemsQuery };
