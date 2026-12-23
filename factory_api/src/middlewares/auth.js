const asyncHandler = require('../utils/asyncHandler');
const { sha256, safeEqualHex } = require('../utils/hash');
const keyRepo = require('../repositories/apiKeys.repository');
const audit = require('../repositories/auditLog.repository');
const exposure = require('../config/exposure');
const logger = require('../utils/logger');

function reject(req, res, reason) {
  // บันทึก audit แบบไม่รอ และไม่ให้ error ของ audit ทำให้ request พัง
  audit.log({ event: 'auth_fail', ip: req.ip, detail: `${reason} ${req.method} ${req.path}` })
    .catch((e) => logger.error({ err: e }, 'audit log failed'));
  return res.status(401).json({ error: 'Unauthorized' });
}

exports.authenticate = asyncHandler(async (req, res, next) => {
  const m = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization || '');
  if (!m) return reject(req, res, 'missing_token');

  const token = m[1];
  if (token.length < 20 || token.length > 200) return reject(req, res, 'malformed_token');

  const tokenHash = sha256(token);
  const key = await keyRepo.findByHash(tokenHash);
  if (!key || !safeEqualHex(key.key_hash, tokenHash)) return reject(req, res, 'unknown_key');
  if (key.revoked_at) return reject(req, res, `revoked key_id=${key.id}`);
  if (key.expires_at && new Date(key.expires_at) <= new Date()) return reject(req, res, `expired key_id=${key.id}`);
  if (exposure.requireKeyExpiry && !key.expires_at) return reject(req, res, `no_expiry key_id=${key.id}`);

  keyRepo.touch(key.id).catch(() => {});
  req.apiKey = { id: key.id, name: key.name, scopes: key.scopes.split(',') };
  next();
});

exports.requireScope = (scope) => (req, res, next) => {
  const s = req.apiKey?.scopes || [];
  if (s.includes('*') || s.includes(scope)) return next();
  audit.log({ event: 'scope_denied', apiKeyId: req.apiKey?.id, ip: req.ip, detail: `need=${scope} ${req.method} ${req.path}` })
    .catch(() => {});
  return res.status(403).json({ error: 'Forbidden' });
};
