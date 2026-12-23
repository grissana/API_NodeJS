const { rw } = require('../config/database');

exports.log = async ({ event, apiKeyId = null, ip = null, detail = null }) => {
  await rw.execute(
    'INSERT INTO audit_logs (event, api_key_id, ip, detail) VALUES (?, ?, ?, ?)',
    [event, apiKeyId, ip, detail ? String(detail).slice(0, 500) : null]
  );
};
