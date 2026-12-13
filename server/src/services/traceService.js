const { Lot } = require('../models');
const AppError = require('../utils/AppError');
const { ITEM_SUMMARY, lotSummary } = require('./lotView');

const LOT_FIELDS = 'lotCode item type status quantity remainingQty supplier parents createdAt';

function findLots(filter) {
  return Lot.find(filter)
    .select(LOT_FIELDS)
    .sort({ createdAt: 1, _id: 1 })
    .populate('item', ITEM_SUMMARY)
    .lean();
}

async function findRoot(lotCode) {
  const lot = await Lot.findOne({ lotCode })
    .select(LOT_FIELDS)
    .populate('item', ITEM_SUMMARY)
    .lean();
  if (!lot) throw AppError.notFound(`No lot found with code ${lotCode}`);
  return lot;
}

const idOf = (value) => String(value);

/**
 * Backward trace: what went into this lot, all the way back to raw material.
 * Walks up one level at a time with a single $in query per level (not one query per lot),
 * then builds a tree: each node's children are its parents, with qtyUsed on the edge.
 */
async function backward(lotCode) {
  const root = await findRoot(lotCode);
  const byId = new Map([[idOf(root._id), root]]);

  let frontier = root.parents.map((p) => idOf(p.lot));
  while (frontier.length > 0) {
    const toFetch = [...new Set(frontier)].filter((id) => !byId.has(id));
    if (toFetch.length === 0) break;
    const lots = await findLots({ _id: { $in: toFetch } });
    lots.forEach((lot) => byId.set(idOf(lot._id), lot));
    frontier = lots.flatMap((lot) => lot.parents.map((p) => idOf(p.lot)));
  }

  const buildNode = (lot, qtyUsed) => ({
    ...lotSummary(lot),
    qtyUsed,
    children: lot.parents
      .filter((p) => byId.has(idOf(p.lot)))
      .map((p) => buildNode(byId.get(idOf(p.lot)), p.qtyUsed)),
  });

  return { root: buildNode(root, null), lotCount: byId.size };
}

/**
 * Forward trace: everything made from this lot, down to finished products.
 * Uses the `parents.lot` index: each level is one query "lots whose parents include
 * any lot of the previous level". Also returns a flat `affected` list for blocking.
 */
async function forward(lotCode) {
  const root = await findRoot(lotCode);
  const byId = new Map([[idOf(root._id), root]]);
  const childrenOf = new Map(); // parent id -> [{ id, qtyUsed }]

  let frontier = [idOf(root._id)];
  while (frontier.length > 0) {
    const frontierSet = new Set(frontier);
    const children = await findLots({ 'parents.lot': { $in: frontier } });
    const next = [];

    for (const child of children) {
      const childId = idOf(child._id);
      for (const parent of child.parents) {
        const parentId = idOf(parent.lot);
        if (!frontierSet.has(parentId)) continue;
        if (!childrenOf.has(parentId)) childrenOf.set(parentId, []);
        childrenOf.get(parentId).push({ id: childId, qtyUsed: parent.qtyUsed });
      }
      if (!byId.has(childId)) {
        byId.set(childId, child);
        next.push(childId);
      }
    }
    frontier = next;
  }

  const buildNode = (lot, qtyUsed) => ({
    ...lotSummary(lot),
    qtyUsed,
    children: (childrenOf.get(idOf(lot._id)) || []).map((edge) =>
      buildNode(byId.get(edge.id), edge.qtyUsed),
    ),
  });

  const affected = [...byId.values()].filter((lot) => lot !== root).map(lotSummary);
  return { root: buildNode(root, null), affected };
}

module.exports = { backward, forward };
