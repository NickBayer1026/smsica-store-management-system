const pool = require('./pool');

/**
 * Run work inside a single PostgreSQL transaction.
 * Sets app.current_user_id (transaction-local) so audit triggers can
 * attribute changes to the signed-in application user.
 *
 * @param {number|null|undefined} userId - authenticated user id (or null)
 * @param {(client: import('pg').PoolClient) => Promise<T>} work
 * @returns {Promise<T>}
 */
async function withTransaction(userId, work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('app.current_user_id', $1, true)", [
      userId == null ? '' : String(userId),
    ]);

    const result = await work(client);

    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackErr) {
      console.error('Rollback failed:', rollbackErr);
    }
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { withTransaction };
