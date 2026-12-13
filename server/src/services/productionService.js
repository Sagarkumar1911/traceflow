const { Item, Recipe, Lot, Movement } = require('../models');
const AppError = require('../utils/AppError');
const { PREVIOUS_STAGE } = require('../config/constants');
const { roundQty } = require('../utils/quantity');
const { generateLotCode } = require('../utils/generateLotCode');
const { runInTransaction } = require('../utils/transaction');
const { ITEM_SUMMARY, itemSummary } = require('./lotView');

/**
 * Picks input lots for `required` units of one item, oldest lot first (FIFO).
 * A requirement may be split over several lots. Pure function: no database access.
 */
function allocateFifo(lots, required) {
  const allocations = [];
  let stillNeeded = required;
  let available = 0;

  for (const lot of lots) {
    available = roundQty(available + lot.remainingQty);
    if (stillNeeded <= 0) continue; // keep counting what is available
    const qtyUsed = roundQty(Math.min(lot.remainingQty, stillNeeded));
    allocations.push({
      lotId: String(lot._id),
      lotCode: lot.lotCode,
      lotRemainingQty: lot.remainingQty,
      qtyUsed,
    });
    stillNeeded = roundQty(stillNeeded - qtyUsed);
  }

  return { allocations, available, missing: Math.max(0, stillNeeded) };
}

/**
 * Builds the production plan from the BOM: for each recipe input, required =
 * qtyPerUnit × quantity, allocated FIFO over active lots. Writes nothing.
 * When `session` is given, every read is part of that transaction.
 */
async function buildPlan(outputItemId, quantity, session = null) {
  const outputItem = await Item.findById(outputItemId).session(session);
  if (!outputItem) throw AppError.notFound('Output item not found');
  if (!outputItem.isActive) throw AppError.badRequest(`${outputItem.code} is deactivated`);

  const inputType = PREVIOUS_STAGE[outputItem.type];
  if (!inputType) throw AppError.badRequest('Raw material is received, not produced');

  const recipe = await Recipe.findOne({ outputItem: outputItem._id })
    .populate('inputs.item', ITEM_SUMMARY)
    .session(session);
  if (!recipe) throw AppError.notFound(`No recipe (BOM) is defined for ${outputItem.code}`);

  const requirements = [];
  const shortages = [];

  for (const input of recipe.inputs) {
    // Recipes are checked when saved; this guards against data changed outside the API.
    if (input.item.type !== inputType) {
      throw AppError.badRequest(`Recipe input ${input.item.code} is not a ${inputType} item`);
    }

    const required = roundQty(input.qtyPerUnit * quantity);
    const lots = await Lot.find({
      item: input.item._id,
      status: 'active',
      remainingQty: { $gt: 0 },
    })
      .sort({ createdAt: 1, _id: 1 })
      .session(session);
    const { allocations, available, missing } = allocateFifo(lots, required);

    const item = itemSummary(input.item);
    requirements.push({ item, qtyPerUnit: input.qtyPerUnit, required, available, allocations });
    if (missing > 0) shortages.push({ item, required, available, missing });
  }

  return {
    outputItem: itemSummary(outputItem),
    quantity,
    requirements,
    shortages,
    canProduce: shortages.length === 0,
  };
}

function describeShortages(shortages) {
  return shortages.map((s) => `${s.item.code} is short by ${s.missing} ${s.item.unit}`).join('; ');
}

/**
 * Takes qty from one lot. The filter only matches if the lot is still active and still
 * has enough stock, so stock can never go negative even under concurrent requests.
 */
async function deductFromLot(lotId, qty, session) {
  const lot = await Lot.findOneAndUpdate(
    { _id: lotId, status: 'active', remainingQty: { $gte: qty } },
    { $inc: { remainingQty: -qty } },
    { returnDocument: 'after', session },
  );
  if (!lot) {
    throw AppError.conflict('Stock changed while producing. Preview again and retry.');
  }

  // Clean up floating-point leftovers and close the lot when it is empty.
  const remaining = Math.max(0, roundQty(lot.remainingQty));
  if (remaining !== lot.remainingQty || remaining === 0) {
    lot.remainingQty = remaining;
    if (remaining === 0) lot.status = 'consumed';
    await lot.save({ session });
  }
}

/**
 * Commits a production run. The plan is recomputed on the server inside the
 * transaction; a plan sent by the client is never trusted. Steps:
 *   1. If this requestId already produced a lot, return that lot (double click / retry).
 *   2. Build the FIFO plan; if anything is short, abort with 409 and the shortage list.
 *   3. Deduct every allocation, create the output lot linked to its parents,
 *      write consumed + produced movements.
 *   4. Commit. Any failure aborts the whole transaction, so nothing is half-applied.
 */
async function produce({ outputItemId, quantity, requestId, note }, user) {
  let result;
  try {
    result = await runInTransaction(async (session) => {
      const previous = await Lot.findOne({ requestId }).session(session);
      if (previous) return { lot: previous, replayed: true };

      const plan = await buildPlan(outputItemId, quantity, session);
      if (!plan.canProduce) {
        throw AppError.conflict(
          `Not enough stock: ${describeShortages(plan.shortages)}`,
          plan.shortages,
        );
      }

      const parents = [];
      const movements = [];
      for (const requirement of plan.requirements) {
        for (const allocation of requirement.allocations) {
          await deductFromLot(allocation.lotId, allocation.qtyUsed, session);
          parents.push({ lot: allocation.lotId, qtyUsed: allocation.qtyUsed });
          movements.push({
            lot: allocation.lotId,
            item: requirement.item.id,
            action: 'consumed',
            qty: allocation.qtyUsed,
            performedBy: user._id,
          });
        }
      }

      const lotCode = await generateLotCode(plan.outputItem.type, { session });
      const [lot] = await Lot.create(
        [
          {
            lotCode,
            item: plan.outputItem.id,
            type: plan.outputItem.type,
            quantity,
            remainingQty: quantity,
            parents,
            requestId,
            createdBy: user._id,
          },
        ],
        { session },
      );

      for (const movement of movements) movement.relatedLot = lot._id;
      movements.push({
        lot: lot._id,
        item: plan.outputItem.id,
        action: 'produced',
        qty: quantity,
        performedBy: user._id,
        note,
      });
      await Movement.insertMany(movements, { session });

      return { lot, replayed: false };
    });
  } catch (err) {
    // Two identical requests raced and the other one won: return its lot.
    if (err.code === 11000 && err.keyPattern && err.keyPattern.requestId) {
      result = { lot: await Lot.findOne({ requestId }), replayed: true };
    } else {
      throw err;
    }
  }

  await result.lot.populate([
    { path: 'item', select: ITEM_SUMMARY },
    { path: 'parents.lot', select: 'lotCode type' },
  ]);
  return result;
}

function preview({ outputItemId, quantity }) {
  return buildPlan(outputItemId, quantity);
}

module.exports = { preview, produce, allocateFifo };
