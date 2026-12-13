const { Item, Lot, Movement } = require('../models');
const { roundQty } = require('../utils/quantity');
const { LOT_STATUSES, ITEM_TYPES } = require('../config/constants');

async function stockByItem() {
  const [items, totals] = await Promise.all([
    Item.find({ isActive: true }).sort({ type: 1, code: 1 }).lean(),
    Lot.aggregate([
      { $match: { status: { $in: ['active', 'blocked'] } } },
      {
        $group: {
          _id: { item: '$item', status: '$status' },
          qty: { $sum: '$remainingQty' },
          lots: { $sum: 1 },
        },
      },
    ]),
  ]);

  const key = (itemId, status) => `${itemId}:${status}`;
  const totalsByKey = new Map(totals.map((t) => [key(t._id.item, t._id.status), t]));

  return items.map((item) => {
    const active = totalsByKey.get(key(item._id, 'active'));
    const blocked = totalsByKey.get(key(item._id, 'blocked'));
    return {
      item: {
        id: String(item._id),
        code: item.code,
        name: item.name,
        type: item.type,
        unit: item.unit,
      },
      availableQty: roundQty(active ? active.qty : 0),
      activeLots: active ? active.lots : 0,
      blockedQty: roundQty(blocked ? blocked.qty : 0),
      blockedLots: blocked ? blocked.lots : 0,
    };
  });
}

async function lotsByStatus() {
  const rows = await Lot.aggregate([
    { $group: { _id: { type: '$type', status: '$status' }, count: { $sum: 1 } } },
  ]);

  // Always return every status and type, with zeros, so the client needs no special cases.
  const byStatus = Object.fromEntries(LOT_STATUSES.map((s) => [s, 0]));
  const byType = Object.fromEntries(
    ITEM_TYPES.map((t) => [t, Object.fromEntries(LOT_STATUSES.map((s) => [s, 0]))]),
  );
  for (const row of rows) {
    byStatus[row._id.status] += row.count;
    byType[row._id.type][row._id.status] = row.count;
  }
  return { byStatus, byType };
}

function recentMovements(limit = 10) {
  return Movement.find()
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit)
    .populate('lot', 'lotCode')
    .populate('item', 'code name unit')
    .populate('relatedLot', 'lotCode')
    .populate('performedBy', 'name');
}

async function getSummary() {
  const [stock, lots, movements] = await Promise.all([
    stockByItem(),
    lotsByStatus(),
    recentMovements(),
  ]);
  return { stock, lots, recentMovements: movements };
}

module.exports = { getSummary };
