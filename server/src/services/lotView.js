// Shared shapes used when lots are read back to the client.

const ITEM_SUMMARY = 'code name type unit';

function itemSummary(item) {
  return {
    id: String(item._id),
    code: item.code,
    name: item.name,
    type: item.type,
    unit: item.unit,
  };
}

// Compact view of a lot used in trace trees and lists. Expects `item` to be populated.
function lotSummary(lot) {
  return {
    id: String(lot._id),
    lotCode: lot.lotCode,
    type: lot.type,
    status: lot.status,
    quantity: lot.quantity,
    remainingQty: lot.remainingQty,
    supplier: lot.supplier,
    createdAt: lot.createdAt,
    item: lot.item ? itemSummary(lot.item) : null,
  };
}

module.exports = { ITEM_SUMMARY, itemSummary, lotSummary };
