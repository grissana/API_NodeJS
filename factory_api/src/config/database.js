const mysql = require('mysql2/promise');
const env = require('./env');

const base = {
  host: env.DB_HOST,
  port: env.DB_PORT,
  database: env.DB_NAME,
  waitForConnections: true,
  queueLimit: 0,
  charset: 'utf8mb4',
  timezone: 'Z', // เก็บ/อ่านเวลาเป็น UTC เสมอ
  connectTimeout: 10_000,
  enableKeepAlive: true
};

// pool อ่านอย่างเดียว (user: factory_ro มีสิทธิ์ SELECT เฉพาะตาราง machines)
const ro = mysql.createPool({
  ...base,
  user: env.DB_RO_USER,
  password: env.DB_RO_PASS,
  connectionLimit: Math.max(2, Math.floor(env.DB_POOL_SIZE / 2))
});

// pool เขียน (user: factory_rw ไม่มี DELETE/DROP/ALTER)
const rw = mysql.createPool({
  ...base,
  user: env.DB_RW_USER,
  password: env.DB_RW_PASS,
  connectionLimit: env.DB_POOL_SIZE
});

async function ping() {
  await ro.query('SELECT 1');
  await rw.query('SELECT 1');
}

async function close() {
  await Promise.allSettled([ro.end(), rw.end()]);
}

module.exports = { ro, rw, ping, close };
