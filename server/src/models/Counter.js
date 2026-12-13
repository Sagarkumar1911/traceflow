const mongoose = require('mongoose');

// One document per lot-code prefix and day, e.g. { _id: 'RAW-20261211', seq: 3 }.
// Atomic $inc on it hands out sequence numbers that never repeat.
const counterSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    seq: { type: Number, default: 0 },
  },
  { versionKey: false },
);

module.exports = mongoose.model('Counter', counterSchema);
