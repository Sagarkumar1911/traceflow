const dashboardService = require('../services/dashboardService');
const reconciliationService = require('../services/reconciliationService');
const { sendSuccess } = require('../utils/response');

async function dashboard(_req, res) {
  sendSuccess(res, await dashboardService.getSummary());
}

async function reconciliation(_req, res) {
  sendSuccess(res, await reconciliationService.check());
}

module.exports = { dashboard, reconciliation };
