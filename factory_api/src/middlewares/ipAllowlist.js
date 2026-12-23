const env = require('../config/env');

// เปิดใช้เมื่อกำหนด IP_ALLOWLIST (ตอนนี้เทียบ IP ตรงๆ)
// TODO: ถ้าต้องการ CIDR (เช่น 203.0.113.0/24) ให้ใช้แพ็กเกจ `ipaddr.js`
const list = new Set(env.IP_ALLOWLIST);
const normalize = (ip) => (ip || '').replace(/^::ffff:/, '');

module.exports = (req, res, next) => {
  if (list.size === 0) return next();
  if (list.has(normalize(req.ip))) return next();
  return res.status(403).json({ error: 'Forbidden' });
};
