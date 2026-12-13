const { Item, Recipe } = require('../models');
const AppError = require('../utils/AppError');
const { PREVIOUS_STAGE } = require('../config/constants');

const POPULATE = [
  { path: 'outputItem', select: 'code name type unit isActive' },
  { path: 'inputs.item', select: 'code name type unit isActive' },
];

/**
 * Enforces the stage rule: semi-finished items are made from raw items and finished
 * items from semi-finished items. Anything else is rejected with field-level errors.
 */
async function assertValidRecipe(outputItemId, inputs) {
  const output = await Item.findById(outputItemId);
  if (!output) throw AppError.notFound('Output item not found');

  const expectedInputType = PREVIOUS_STAGE[output.type];
  if (!expectedInputType) {
    throw AppError.badRequest('Raw materials are received, so they cannot have a recipe', [
      { field: 'outputItem', message: 'Choose a semi-finished or finished item' },
    ]);
  }

  const inputItems = await Item.find({ _id: { $in: inputs.map((i) => i.item) } });
  const byId = new Map(inputItems.map((item) => [item.id, item]));

  const errors = [];
  inputs.forEach((input, index) => {
    const item = byId.get(input.item);
    if (!item) {
      errors.push({ field: `inputs.${index}.item`, message: 'Item not found' });
    } else if (item.type !== expectedInputType) {
      errors.push({
        field: `inputs.${index}.item`,
        message: `${item.code} is ${item.type}; a ${output.type} item must be made from ${expectedInputType} items`,
      });
    }
  });

  if (errors.length > 0) {
    throw AppError.badRequest('Recipe inputs must be exactly one stage before the output', errors);
  }
}

async function createRecipe({ outputItem, inputs }) {
  await assertValidRecipe(outputItem, inputs);
  const recipe = await Recipe.create({ outputItem, inputs });
  return recipe.populate(POPULATE);
}

function listRecipes() {
  return Recipe.find().populate(POPULATE).sort({ createdAt: -1 });
}

async function getRecipeByOutputItem(outputItemId) {
  const recipe = await Recipe.findOne({ outputItem: outputItemId }).populate(POPULATE);
  if (!recipe) throw AppError.notFound('No recipe defined for this item');
  return recipe;
}

async function updateRecipe(id, { inputs }) {
  const recipe = await Recipe.findById(id);
  if (!recipe) throw AppError.notFound('Recipe not found');

  await assertValidRecipe(recipe.outputItem.toString(), inputs);
  recipe.inputs = inputs;
  await recipe.save();
  return recipe.populate(POPULATE);
}

module.exports = { createRecipe, listRecipes, getRecipeByOutputItem, updateRecipe };
