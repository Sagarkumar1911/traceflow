const mongoose = require('mongoose');

/**
 * Connects to MongoDB and builds every model's indexes before the app takes traffic.
 * The unique indexes (lotCode, requestId, email, item code) are part of the business
 * rules, so they must exist before the first request.
 */
async function connectDB(uri, options = {}) {
  await mongoose.connect(uri, options);
  // Requiring the models registers them; init() waits for their indexes.
  require('../models');
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  return mongoose.connection;
}

async function disconnectDB() {
  await mongoose.disconnect();
}

module.exports = { connectDB, disconnectDB };
