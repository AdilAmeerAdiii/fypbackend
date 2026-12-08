// Runs the API on Netlify as one serverless function: netlify.toml sends
// every /api/* request here. (`npm start` runs the same app as a normal
// server instead, for your own computer or hosts like Render.)
//
// Netlify keeps a function warm between requests for a while, so the
// MongoDB connection made by the first request is reused by later ones.
const serverless = require('serverless-http');

const { createApp } = require('../../src/app');
const { config, configProblems } = require('../../src/config');
const { connectDatabase, explainDatabaseError, isDatabaseConnected } = require('../../src/db');

// Netlify stops a function after 10 seconds, so stop waiting for MongoDB
// well before that: the request then gets 503 DATABASE_UNAVAILABLE
// instead of a timeout.
const CONNECT_TIMEOUT_MS = 5000;

let connecting = null;

/** Connects unless already connected; a failure is logged, not thrown. */
function ensureDatabase() {
  if (isDatabaseConnected()) return Promise.resolve();
  if (!connecting) {
    connecting = connectDatabase(config.mongoUri, config.mongoDbName, {
      timeoutMs: CONNECT_TIMEOUT_MS,
    })
      .catch((err) => console.error(`MongoDB: ${explainDatabaseError(err)}`))
      .finally(() => {
        connecting = null;
      });
  }
  return connecting;
}

const handle = serverless(createApp(), {
  // Requests arrive as /api/... through the rewrite in netlify.toml, or as
  // /.netlify/functions/api/... when the function is called directly.
  request(req) {
    req.url = req.url.replace(/^\/\.netlify\/functions\/api(?=[/?]|$)/, '/api');
  },
});

function misconfigured(problems) {
  return {
    statusCode: 500,
    headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
    body: JSON.stringify({
      error: {
        code: 'SERVER_MISCONFIGURED',
        message: `The server's environment variables need fixing: ${problems.join(' ')}`,
      },
    }),
  };
}

exports.handler = async (event, context) => {
  const problems = configProblems();
  if (problems.length) {
    console.error(`Environment variables need fixing: ${problems.join(' ')}`);
    return misconfigured(problems);
  }
  await ensureDatabase();
  return handle(event, context);
};
