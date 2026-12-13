const { z, objectId, positiveQty } = require('./common');

const previewSchema = z.object({
  outputItemId: objectId,
  quantity: positiveQty,
});

// requestId is created by the client once per production attempt (e.g. crypto.randomUUID()).
const produceSchema = previewSchema.extend({
  requestId: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9-]{8,64}$/, 'requestId must be 8-64 letters, digits or dashes'),
  note: z.string().trim().max(500).optional(),
});

module.exports = { previewSchema, produceSchema };
