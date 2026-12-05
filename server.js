const { Pool } = require('pg');
const { createApp } = require('./app');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5
});

const server = createApp((text) => pool.query(text));

server.listen(3000, '0.0.0.0', () => {
  console.log('api listening on 3000');
});

async function shutdown() {
  await pool.end();
  server.close(() => process.exit(0));
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
