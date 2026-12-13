const QRCode = require('qrcode');
const { Item, Lot, Movement } = require('../models');
const AppError = require('../utils/AppError');
const { generateLotCode } = require('../utils/generateLotCode');
const { runInTransaction } = require('../utils/transaction');
const { ITEM_SUMMARY } = require('./lotView');
const traceService = require('./traceService');

/** Operator receives raw material: creates a raw lot and a "received" movement together. */
async function receiveLot({ itemId, quantity, supplier, note }, user) {
  const item = await Item.findById(itemId);
  if (!item) throw AppError.notFound('Item not found');
  if (!item.isActive) throw AppError.badRequest(`${item.code} is deactivated`);
  if (item.type !== 'raw') {
    throw AppError.badRequest(
      'Only raw material is received. Semi-finished and finished lots are produced.',
      [{ field: 'itemId', message: `${item.code} is a ${item.type} item` }],
    );
  }

  const lot = await runInTransaction(async (session) => {
    const lotCode = await generateLotCode('raw', { session });
    const [created] = await Lot.create(
      [
        {
          lotCode,
          item: item._id,
          type: 'raw',
          quantity,
          remainingQty: quantity,
          supplier,
          createdBy: user._id,
        },
      ],
      { session },
    );
    await Movement.create(
      [
        {
          lot: created._id,
          item: item._id,
          action: 'received',
          qty: quantity,
          performedBy: user._id,
          note,
        },
      ],
      { session },
    );
    return created;
  });

  return lot.populate('item', ITEM_SUMMARY);
}

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function listLots({ type, status, item, search, page, limit }) {
  const filter = {};
  if (type) filter.type = type;
  if (status) filter.status = status;
  if (item) filter.item = item;
  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ lotCode: pattern }, { supplier: pattern }];
  }

  const [lots, total] = await Promise.all([
    Lot.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('item', ITEM_SUMMARY)
      .populate('createdBy', 'name'),
    Lot.countDocuments(filter),
  ]);

  return { lots, page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
}

/** Everything the Lot Detail page needs for one scanned or typed code. */
async function getLotByCode(lotCode) {
  const lot = await Lot.findOne({ lotCode })
    .populate('item', ITEM_SUMMARY)
    .populate('createdBy', 'name')
    .populate({
      path: 'parents.lot',
      select: 'lotCode type item',
      populate: { path: 'item', select: ITEM_SUMMARY },
    });
  if (!lot) throw AppError.notFound(`No lot found with code ${lotCode}`);

  const movements = await Movement.find({ lot: lot._id })
    .sort({ createdAt: 1, _id: 1 })
    .populate('performedBy', 'name')
    .populate('relatedLot', 'lotCode');

  return { lot, movements };
}

/** QR image for a lot. The QR holds only the lot code, never any other data. */
async function getLotQr(id) {
  const lot = await Lot.findById(id).select('lotCode');
  if (!lot) throw AppError.notFound('Lot not found');
  const dataUrl = await QRCode.toDataURL(lot.lotCode, { margin: 1, width: 320 });
  return { lotCode: lot.lotCode, dataUrl };
}

/**
 * Changes a lot's status between active and blocked and logs a movement.
 * The status condition is part of the update, so two admins cannot block the same lot twice.
 */
async function changeBlockStatus(id, { from, to, action, reason }, user) {
  const lot = await runInTransaction(async (session) => {
    const updated = await Lot.findOneAndUpdate(
      { _id: id, status: from },
      { $set: { status: to } },
      { returnDocument: 'after', session },
    );
    if (!updated) {
      const existing = await Lot.findById(id).session(session);
      if (!existing) throw AppError.notFound('Lot not found');
      throw AppError.conflict(`Only ${from} lots can be ${action}; this lot is ${existing.status}`);
    }
    await Movement.create(
      [
        {
          lot: updated._id,
          item: updated.item,
          action,
          qty: updated.remainingQty,
          performedBy: user._id,
          note: reason,
        },
      ],
      { session },
    );
    return updated;
  });
  return lot.populate('item', ITEM_SUMMARY);
}

/** Blocks a lot and returns every lot made from it, so the admin sees what is affected. */
async function blockLot(id, reason, user) {
  const lot = await changeBlockStatus(
    id,
    { from: 'active', to: 'blocked', action: 'blocked', reason },
    user,
  );
  const { affected } = await traceService.forward(lot.lotCode);
  return { lot, affected };
}

function unblockLot(id, reason, user) {
  return changeBlockStatus(
    id,
    { from: 'blocked', to: 'active', action: 'unblocked', reason },
    user,
  );
}

module.exports = { receiveLot, listLots, getLotByCode, getLotQr, blockLot, unblockLot };
