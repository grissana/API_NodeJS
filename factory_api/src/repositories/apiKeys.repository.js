const { rw } = require('../config/database');

// ตาราง api_keys / audit_logs ใช้ pool rw (ต้องอัปเดต last_used_at ได้)
exports.findByHash = async (keyHash) => {
  const [rows] = await rw.execute(
    'SELECT id, name, key_hash, scopes, expires_at, revoked_at FROM api_keys WHERE key_hash = ? LIMIT 1',
    [keyHash]
  );
  return rows[0] || null;
};

exports.insert = async ({ name, keyPrefix, keyHash, scopes, expiresAt }) => {
  const [r] = await rw.execute(
    'INSERT INTO api_keys (name, key_prefix, key_hash, scopes, expires_at) VALUES (?, ?, ?, ?, ?)',
    [name, keyPrefix, keyHash, scopes, expiresAt]
  );
  return r.insertId;
};

exports.list = async () => {
  const [rows] = await rw.execute(
    `SELECT id, name, key_prefix, scopes, expires_at, revoked_at, last_used_at, created_at
       FROM api_keys ORDER BY id DESC`
  );
  return rows;
};

exports.revoke = async (id) => {
  const [r] = await rw.execute(
    'UPDATE api_keys SET revoked_at = UTC_TIMESTAMP() WHERE id = ? AND revoked_at IS NULL',
    [id]
  );
  return r.affectedRows > 0;
};

// อัปเดตไม่เกินนาทีละครั้ง ลดภาระเขียนบน SD card
exports.touch = async (id) => {
  await rw.execute(
    `UPDATE api_keys SET last_used_at = UTC_TIMESTAMP()
      WHERE id = ? AND (last_used_at IS NULL OR last_used_at < UTC_TIMESTAMP() - INTERVAL 60 SECOND)`,
    [id]
  );
};
