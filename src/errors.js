/**
 * An error the app can show. Sent as
 * `{ "error": { "code", "message", ...extra } }` with [status].
 */
class ApiError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

function notFound(req, res) {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'No such endpoint.' } });
}

// Express recognises an error handler by its four parameters.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof ApiError) {
    return res
      .status(err.status)
      .json({ error: { code: err.code, message: err.message, ...err.extra } });
  }
  if (err.type === 'entity.parse.failed') {
    return res
      .status(400)
      .json({ error: { code: 'INVALID_JSON', message: 'The request body is not valid JSON.' } });
  }
  console.error(err);
  return res
    .status(500)
    .json({ error: { code: 'SERVER_ERROR', message: 'Something went wrong. Please try again.' } });
}

module.exports = { ApiError, notFound, errorHandler };
