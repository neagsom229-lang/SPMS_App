require('dotenv').config();
const { Pool } = require('pg');
const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});
pool.query(
  "SELECT column_name FROM information_schema.columns WHERE table_name = 'tbl_users' ORDER BY ordinal_position",
  (err, res) => {
    console.log('tbl_users columns:', err ? err.message : res.rows);
    pool.end();
  }
);