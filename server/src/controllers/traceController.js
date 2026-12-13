const traceService = require('../services/traceService');
const { sendSuccess } = require('../utils/response');

async function backward(req, res) {
  sendSuccess(res, await traceService.backward(req.valid.params.lotCode));
}

async function forward(req, res) {
  sendSuccess(res, await traceService.forward(req.valid.params.lotCode));
}

module.exports = { backward, forward };
