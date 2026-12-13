const authService = require('../services/authService');
const { sendSuccess } = require('../utils/response');

async function login(req, res) {
  const { email, password } = req.valid.body;
  sendSuccess(res, await authService.login(email, password));
}

function me(req, res) {
  sendSuccess(res, req.user);
}

module.exports = { login, me };
