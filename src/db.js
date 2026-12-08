const mongoose = require('mongoose');

const User = require('./models/User');

/**
 * Connects, then builds the indexes that keep email and phone unique.
 * Gives up after [timeoutMs] if MongoDB can't be reached.
 */
async function connectDatabase(uri, dbName, { timeoutMs = 10_000 } = {}) {
  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: timeoutMs });
  await User.createIndexes();
}

function isDatabaseConnected() {
  return mongoose.connection.readyState === 1;
}

function disconnectDatabase() {
  return mongoose.disconnect();
}

/** Why connecting failed, in words that say what to fix. */
function explainDatabaseError(err) {
  const text = `${err && err.name} ${err && err.message}`;
  if (/bad auth|authentication failed/i.test(text)) {
    return 'MongoDB rejected the username or password in MONGODB_URI (backend/.env).';
  }
  if (/querySrv|ENOTFOUND|EREFUSED/i.test(text)) {
    return 'Could not find the MongoDB cluster: check the address in MONGODB_URI and your internet connection.';
  }
  if (/ServerSelection|whitelist|timed out/i.test(text)) {
    return (
      "Could not reach MongoDB Atlas. Usually Atlas is refusing this computer's IP address: " +
      'in Atlas open Network Access and add your current IP (or 0.0.0.0/0 while testing).'
    );
  }
  return err && err.message ? err.message : String(err);
}

module.exports = { connectDatabase, isDatabaseConnected, disconnectDatabase, explainDatabaseError };
