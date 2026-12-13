/**
 * Runs the API against a throwaway in-memory MongoDB replica set, already seeded.
 * Useful for trying TraceFlow without an Atlas account. Data is lost when it stops.
 *
 * Run: npm run dev:memory
 */
const { MongoMemoryReplSet } = require('mongodb-memory-server');

async function main() {
  // A replica set (not a single server) because production uses transactions.
  const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGODB_URI = replSet.getUri('traceflow');
  process.env.JWT_SECRET ||= 'dev-only-secret-not-for-production-use-0001';

  // Loaded only after MONGODB_URI is set, because config/env.js validates it on load.
  const { start } = require('../server');
  const { seedDemo } = require('../seed/seed');

  await start();
  await seedDemo();

  const stop = async () => {
    await replSet.stop();
  };
  process.on('exit', stop);
}

main().catch((err) => {
  console.error('Could not start the in-memory database:', err.message);
  process.exit(1);
});
