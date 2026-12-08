const path = require('path');

const isTest = process.env.NODE_ENV === 'test';

// Tests never read .env: they use their own in-memory database.
if (!isTest) {
  require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
}

const config = {
  env: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 4000,
  mongoUri: (process.env.MONGODB_URI || '').trim(),
  mongoDbName: (process.env.MONGODB_DB || 'pathivox').trim(),
  jwtSecret: process.env.JWT_SECRET || (isTest ? 'test-secret-that-is-long-enough-for-jwt' : ''),
  // How long a login lasts before the app has to log in again.
  tokenLifetime: '30d',
};

/** What is missing or wrong in .env, as sentences; empty when all is well. */
function configProblems() {
  const problems = [];
  if (!config.mongoUri) {
    problems.push('MONGODB_URI is missing: add your MongoDB Atlas connection string.');
  } else if (/<[^>]*>/.test(config.mongoUri)) {
    problems.push(
      'MONGODB_URI still contains a <...> placeholder: put the real value there, without the < >.',
    );
  }
  if (config.jwtSecret.length < 32) {
    problems.push('JWT_SECRET must be at least 32 characters of random text.');
  }
  return problems;
}

module.exports = { config, configProblems };
