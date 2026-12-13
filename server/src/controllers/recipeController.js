const recipeService = require('../services/recipeService');
const { sendSuccess } = require('../utils/response');

async function create(req, res) {
  sendSuccess(res, await recipeService.createRecipe(req.valid.body), 201);
}

async function list(_req, res) {
  sendSuccess(res, await recipeService.listRecipes());
}

async function getByOutputItem(req, res) {
  sendSuccess(res, await recipeService.getRecipeByOutputItem(req.valid.params.outputItemId));
}

async function update(req, res) {
  sendSuccess(res, await recipeService.updateRecipe(req.valid.params.id, req.valid.body));
}

module.exports = { create, list, getByOutputItem, update };
