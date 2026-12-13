const mongoose = require('mongoose');
const { MOVEMENT_ACTIONS } = require('../config/constants');

// The audit log. Every stock or status change on a lot writes one movement.
const movementSchema = new mongoose.Schema(
  {
    lot: { type: mongoose.Schema.Types.ObjectId, ref: 'Lot', required: true },
    // Stored here too so stock can be reconciled per item without a join.
    item: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true },
    action: { type: String, enum: MOVEMENT_ACTIONS, required: true },
    qty: { type: Number, required: true, min: 0 },
    relatedLot: { type: mongoose.Schema.Types.ObjectId, ref: 'Lot' },
    performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    note: { type: String, trim: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

movementSchema.index({ lot: 1, createdAt: -1 });
movementSchema.index({ item: 1, action: 1 });
movementSchema.index({ createdAt: -1 });

// Movements are append-only: refuse any update or delete through Mongoose.
function rejectChange() {
  throw new Error('Movements are append-only and cannot be changed or deleted');
}
movementSchema.pre(
  [
    'updateOne',
    'updateMany',
    'findOneAndUpdate',
    'replaceOne',
    'findOneAndReplace',
    'deleteOne',
    'deleteMany',
    'findOneAndDelete',
  ],
  rejectChange,
);

module.exports = mongoose.model('Movement', movementSchema);
