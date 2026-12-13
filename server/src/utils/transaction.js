const mongoose = require('mongoose');

/**
 * Runs `work(session)` inside a MongoDB transaction and returns its result.
 * Either every write in `work` is saved, or none is.
 * The driver retries `work` on transient write conflicts (two requests touching the
 * same lot at once), so `work` must read fresh data each time it runs.
 */
async function runInTransaction(work) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

module.exports = { runInTransaction };
