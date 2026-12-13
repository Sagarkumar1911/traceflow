const { z, objectId, positiveQty } = require('./common');

const recipeInputs = z
  .array(z.object({ item: objectId, qtyPerUnit: positiveQty }))
  .min(1, 'Add at least one input')
  .refine((inputs) => new Set(inputs.map((i) => i.item)).size === inputs.length, {
    message: 'Each input item can appear only once',
  });

const createRecipeSchema = z.object({
  outputItem: objectId,
  inputs: recipeInputs,
});

const updateRecipeSchema = z.object({ inputs: recipeInputs });

const outputItemParam = z.object({ outputItemId: objectId });

module.exports = { createRecipeSchema, updateRecipeSchema, outputItemParam };
