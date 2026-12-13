const mongoose = require('mongoose');
const { ITEM_TYPES, LOT_STATUSES } = require('../config/constants');

// One collection holds raw lots, semi-finished batches and finished products.
// `parents` links each lot to the lots it was made from, which is all the trace needs.
const parentSchema = new mongoose.Schema(
  {
    lot: { type: mongoose.Schema.Types.ObjectId, ref: 'Lot', required: true },
    qtyUsed: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const lotSchema = new mongoose.Schema(
  {
    lotCode: { type: String, required: true, unique: true },
    item: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true },
    type: { type: String, enum: ITEM_TYPES, required: true }, // copied from the item
    quantity: { type: Number, required: true, min: 0 },
    remainingQty: { type: Number, required: true, min: 0 },
    status: { type: String, enum: LOT_STATUSES, default: 'active' },
    supplier: { type: String, trim: true }, // raw lots only
    parents: { type: [parentSchema], default: [] },
    // Client-generated id of the production request that created this lot.
    // A unique index on it makes a double click or a retry harmless.
    requestId: { type: String },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);

// "Active lots of item X, oldest first" is the FIFO allocation query and the stock query.
lotSchema.index({ item: 1, status: 1, createdAt: 1 });
// Forward trace: "which lots have this lot as a parent?"
lotSchema.index({ 'parents.lot': 1 });
// Idempotency for production requests. Partial, so raw lots without a requestId are ignored.
lotSchema.index(
  { requestId: 1 },
  { unique: true, partialFilterExpression: { requestId: { $type: 'string' } } },
);

module.exports = mongoose.model('Lot', lotSchema);
