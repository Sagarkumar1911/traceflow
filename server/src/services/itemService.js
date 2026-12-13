const { Item } = require('../models');
const AppError = require('../utils/AppError');

function createItem(data) {
  // Duplicate codes hit the unique index and become a 409.
  return Item.create(data);
}

function listItems({ type, active }) {
  const filter = {};
  if (type) filter.type = type;
  if (active !== undefined) filter.isActive = active;
  return Item.find(filter).sort({ type: 1, code: 1 });
}

async function updateItem(id, changes) {
  const item = await Item.findByIdAndUpdate(id, changes, {
    returnDocument: 'after',
    runValidators: true,
  });
  if (!item) throw AppError.notFound('Item not found');
  return item;
}

module.exports = { createItem, listItems, updateItem };
