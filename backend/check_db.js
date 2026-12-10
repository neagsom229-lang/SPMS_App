const { Pool } = require('pg');
const pool = new Pool({
  host: '127.0.0.1',
  user: 'postgres',
  password: 'postgres',
  database: 'spms',
});
pool.query(
  "SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'tbl_users' ORDER BY ordinal_position",
  (err, res) => {
    console.log('tbl_users columns:', err ? err.message : res.rows);
    pool.end();
  }
);