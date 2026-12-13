const env = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const { createApp } = require('./app');

async function start() {
  await connectDB(env.MONGODB_URI);
  const server = createApp().listen(env.PORT, () => {
    console.log(`TraceFlow API listening on http://localhost:${env.PORT}/api`);
  });

  // Close connections cleanly on Ctrl+C or when the host stops the process.
  const shutdown = async () => {
    server.close();
    await disconnectDB();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  return server;
}

if (require.main === module) {
  start().catch((err) => {
    console.error('Failed to start the server:', err.message);
    process.exit(1);
  });
}

module.exports = { start };
