const productionService = require('../services/productionService');
const { sendSuccess } = require('../utils/response');

async function preview(req, res) {
  sendSuccess(res, await productionService.preview(req.valid.body));
}

async function produce(req, res) {
  const result = await productionService.produce(req.valid.body, req.user);
  // 201 when a lot was created now, 200 when this requestId had already produced one.
  sendSuccess(res, result, result.replayed ? 200 : 201);
}

module.exports = { preview, produce };
