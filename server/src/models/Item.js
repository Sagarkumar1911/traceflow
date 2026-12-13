const mongoose = require('mongoose');
const { ITEM_TYPES, UNITS } = require('../config/constants');

const itemSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    // type and code cannot change after creation (see the item validator), so recipes
    // and lots that point at an item stay valid.
    type: { type: String, enum: ITEM_TYPES, required: true },
    unit: { type: String, enum: UNITS, required: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

itemSchema.index({ type: 1, isActive: 1 });

module.exports = mongoose.model('Item', itemSchema);
