const itemService = require('../services/itemService');
const { sendSuccess } = require('../utils/response');

async function create(req, res) {
  sendSuccess(res, await itemService.createItem(req.valid.body), 201);
}

async function list(req, res) {
  sendSuccess(res, await itemService.listItems(req.valid.query));
}

async function update(req, res) {
  sendSuccess(res, await itemService.updateItem(req.valid.params.id, req.valid.body));
}

module.exports = { create, list, update };
