const { MongoMemoryReplSet } = require('mongodb-memory-server');

// Starts one in-memory replica set for the whole test run (transactions need a replica set).
// Each test file then uses its own database on it (see helpers.js).
module.exports = async function globalSetup() {
  const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  globalThis.__MONGO_REPLSET__ = replSet;
  process.env.MONGO_TEST_URI = replSet.getUri();
};
