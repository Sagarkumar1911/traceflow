const mongoose = require('mongoose');

// A recipe is the bill of materials (BOM) for one semi-finished or finished item:
// how much of each input is needed to make ONE unit of the output.
const recipeInputSchema = new mongoose.Schema(
  {
    item: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true },
    qtyPerUnit: { type: Number, required: true, min: [0.000001, 'qtyPerUnit must be > 0'] },
  },
  { _id: false },
);

const recipeSchema = new mongoose.Schema(
  {
    // unique: one recipe per output item.
    outputItem: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true, unique: true },
    inputs: {
      type: [recipeInputSchema],
      validate: [(v) => v.length > 0, 'A recipe needs at least one input'],
    },
  },
  { timestamps: true },
);

module.exports = mongoose.model('Recipe', recipeSchema);
