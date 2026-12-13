const userService = require('../services/userService');
const { sendSuccess } = require('../utils/response');

async function create(req, res) {
  sendSuccess(res, await userService.createUser(req.valid.body), 201);
}

async function list(_req, res) {
  sendSuccess(res, await userService.listUsers());
}

async function update(req, res) {
  sendSuccess(res, await userService.updateUser(req.valid.params.id, req.valid.body, req.user));
}

module.exports = { create, list, update };
