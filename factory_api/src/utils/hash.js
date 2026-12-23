const crypto = require('crypto');

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

// สร้าง key เช่น fk_ro_<64 hex>
const generateKey = (prefix) => `${prefix}_${crypto.randomBytes(32).toString('hex')}`;

// เปรียบเทียบ hex string แบบ constant-time
function safeEqualHex(a, b) {
  const ba = Buffer.from(String(a), 'hex');
  const bb = Buffer.from(String(b), 'hex');
  if (ba.length === 0 || ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

module.exports = { sha256, generateKey, safeEqualHex };
