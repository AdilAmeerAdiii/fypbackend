const cors = require('cors');
const express = require('express');

const { isDatabaseConnected } = require('./db');
const { ApiError, notFound, errorHandler } = require('./errors');
const { authRouter } = require('./routes/auth');

function requireDatabase(req, res, next) {
  if (!isDatabaseConnected()) {
    throw new ApiError(
      503,
      'DATABASE_UNAVAILABLE',
      "The server can't reach its database right now. Please try again in a moment.",
    );
  }
  next();
}

function createApp() {
  const app = express();
  // The app (including Flutter web on any localhost port) calls this API;
  // logins use a Bearer token, not cookies, so any origin may call it.
  app.use(cors());
  app.use(express.json({ limit: '10kb' }));

  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', database: isDatabaseConnected() ? 'connected' : 'disconnected' });
  });
  app.use('/api/auth', requireDatabase, authRouter);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
