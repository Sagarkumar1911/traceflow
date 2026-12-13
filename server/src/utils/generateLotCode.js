const { Counter } = require('../models');
const { LOT_CODE_PREFIX } = require('../config/constants');

function formatDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

/**
 * Returns the next lot code for an item type, e.g. RAW-20261211-0001.
 *
 * The number comes from one atomic findOneAndUpdate with $inc on a per-day counter,
 * so two operators saving at the same moment always get different numbers.
 * When called with a session, the increment is part of the caller's transaction:
 * if the transaction aborts, the number is given back and no gap appears.
 */
async function generateLotCode(itemType, { session, date = new Date() } = {}) {
  const key = `${LOT_CODE_PREFIX[itemType]}-${formatDate(date)}`;
  const counter = await Counter.findOneAndUpdate(
    { _id: key },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after', session },
  );
  return `${key}-${String(counter.seq).padStart(4, '0')}`;
}

module.exports = { generateLotCode };
