const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const app = require('./app');
const pool = require('./db/pool');

const PORT = Number(process.env.PORT || 5000);

async function start() {
  try {
    await pool.query('SELECT 1');
    console.log('Connected to PostgreSQL');
  } catch (err) {
    console.error('PostgreSQL connection failed:', err.message);
    console.error('Check .env DB_* settings and ensure PostgreSQL is running.');
  }

  app.listen(PORT, () => {
    console.log(`SMSICA API listening on http://localhost:${PORT}`);
  });
}

start();
