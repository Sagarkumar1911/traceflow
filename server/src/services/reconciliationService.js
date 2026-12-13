const { Item, Lot, Movement } = require('../models');
const { roundQty } = require('../utils/quantity');

const TOLERANCE = 1e-6;

/**
 * Proves stock is consistent. For every item:
 *   expected = (received + produced) - consumed      ← from the append-only movement log
 *   actual   = sum of remainingQty over all its lots  ← from the lots collection
 * The two are computed from different collections, so a bug that changed one without
 * the other shows up here as a FAIL.
 */
async function check() {
  const [items, lotTotals, movementTotals] = await Promise.all([
    Item.find().sort({ type: 1, code: 1 }).lean(),
    Lot.aggregate([{ $group: { _id: '$item', qty: { $sum: '$remainingQty' } } }]),
    Movement.aggregate([
      { $match: { action: { $in: ['received', 'produced', 'consumed'] } } },
      { $group: { _id: { item: '$item', action: '$action' }, qty: { $sum: '$qty' } } },
    ]),
  ]);

  const lotQty = new Map(lotTotals.map((t) => [String(t._id), t.qty]));
  const movedQty = new Map(movementTotals.map((t) => [`${t._id.item}:${t._id.action}`, t.qty]));
  const moved = (itemId, action) => movedQty.get(`${itemId}:${action}`) || 0;

  const rows = items.map((item) => {
    const id = String(item._id);
    const received = roundQty(moved(id, 'received'));
    const produced = roundQty(moved(id, 'produced'));
    const consumed = roundQty(moved(id, 'consumed'));
    const expected = roundQty(received + produced - consumed);
    const actual = roundQty(lotQty.get(id) || 0);
    const difference = roundQty(actual - expected);
    return {
      item: { id, code: item.code, name: item.name, type: item.type, unit: item.unit },
      received,
      produced,
      consumed,
      expected,
      actual,
      difference,
      pass: Math.abs(difference) < TOLERANCE,
    };
  });

  return { checkedAt: new Date(), pass: rows.every((r) => r.pass), items: rows };
}

module.exports = { check };
