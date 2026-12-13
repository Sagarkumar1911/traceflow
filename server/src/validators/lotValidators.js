const { z, objectId, positiveQty, pagination } = require('./common');
const { ITEM_TYPES, LOT_STATUSES } = require('../config/constants');

const receiveLotSchema = z.object({
  itemId: objectId,
  quantity: positiveQty,
  supplier: z.string().trim().min(2, 'Supplier is required').max(120),
  note: z.string().trim().max(500).optional(),
});

const listLotsQuery = z.object({
  type: z.enum(ITEM_TYPES).optional(),
  status: z.enum(LOT_STATUSES).optional(),
  item: objectId.optional(),
  search: z.string().trim().max(60).optional(),
  ...pagination,
});

const lotCodeParam = z.object({
  lotCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^(RAW|SEMI|FIN)-\d{8}-\d{4,}$/, 'Not a valid lot code'),
});

const blockLotSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

module.exports = { receiveLotSchema, listLotsQuery, lotCodeParam, blockLotSchema };
