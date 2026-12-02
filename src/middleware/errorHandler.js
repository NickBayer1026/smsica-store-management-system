/**
 * Maps PostgreSQL SQLSTATE / application errors to HTTP responses.
 * Mapping follows proposal Section 8.3.
 */
function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  // PostgreSQL errors carry SQLSTATE in err.code
  const pgStatusByCode = {
    '23505': 409, // unique_violation
    '23503': 400, // foreign_key_violation
    '23502': 400, // not_null_violation
    '23514': 400, // check_violation
    P0001: 400, // raise_exception (procedures/triggers) - message returned as is
    P0002: 404, // no_data_found
    23001: 409, // restrict_violation (hard delete attempted)
  };

  if (err && err.code && pgStatusByCode[err.code]) {
    const status = pgStatusByCode[err.code];
    // Prefer the DB-raised message for P0001; otherwise use a clear message.
    const message =
      err.code === 'P0001' || err.code === 'P0002' || err.code === '23001'
        ? err.message
        : err.message || 'Database error.';
    return res.status(status).json({ message });
  }

  const status = Number.isInteger(err.status) ? err.status : 500;
  const message = status === 500 ? 'Internal server error.' : err.message || 'Request failed.';

  if (status === 500) {
    console.error(err);
  }

  return res.status(status).json({ message });
}

module.exports = errorHandler;
