const lotService = require('../services/lotService');
const { sendSuccess } = require('../utils/response');

async function receive(req, res) {
  sendSuccess(res, await lotService.receiveLot(req.valid.body, req.user), 201);
}

async function list(req, res) {
  sendSuccess(res, await lotService.listLots(req.valid.query));
}

async function getByCode(req, res) {
  sendSuccess(res, await lotService.getLotByCode(req.valid.params.lotCode));
}

async function qr(req, res) {
  sendSuccess(res, await lotService.getLotQr(req.valid.params.id));
}

async function block(req, res) {
  sendSuccess(res, await lotService.blockLot(req.valid.params.id, req.valid.body.reason, req.user));
}

async function unblock(req, res) {
  sendSuccess(
    res,
    await lotService.unblockLot(req.valid.params.id, req.valid.body.reason, req.user),
  );
}

module.exports = { receive, list, getByCode, qr, block, unblock };
