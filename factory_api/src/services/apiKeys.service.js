const repo = require('../repositories/apiKeys.repository');
const audit = require('../repositories/auditLog.repository');
const exposure = require('../config/exposure');
const { generateKey, sha256 } = require('../utils/hash');
const { AppError } = require('../utils/errors');

// TODO: เพิ่ม scope ใหม่ที่นี่เมื่อมี resource อื่น เช่น 'alarms:read'
const ALLOWED_SCOPES = ['*', 'machines:read', 'machines:write', 'admin:keys'];

function pickPrefix(scopes) {
  if (scopes.includes('*') || scopes.includes('admin:keys')) return 'fk_admin';
  if (scopes.every((s) => s.endsWith(':read'))) return 'fk_ro';
  return 'fk_rw';
}

exports.create = async ({ name, scopes, expiresInDays, actorId = null }) => {
  const bad = scopes.filter((s) => !ALLOWED_SCOPES.includes(s));
  if (bad.length) throw new AppError(400, `Unknown scope: ${bad.join(', ')}`);
  if (exposure.requireKeyExpiry && !expiresInDays) {
    throw new AppError(400, 'expiresInDays is required in public mode');
  }

  const key = generateKey(pickPrefix(scopes));
  const expiresAt = expiresInDays ? new Date(Date.now() + expiresInDays * 86_400_000) : null;

  const id = await repo.insert({
    name,
    keyPrefix: key.slice(0, 14), // เก็บไว้ดูว่าเป็น key ตัวไหน (ไม่ใช่ตัว key เต็ม)
    keyHash: sha256(key),
    scopes: scopes.join(','),
    expiresAt
  });

  await audit.log({ event: 'key_created', apiKeyId: actorId, detail: `id=${id} name=${name} scopes=${scopes.join(',')}` });
  // key เต็มส่งกลับครั้งเดียวเท่านั้น ใน DB มีแต่ hash
  return { id, name, scopes, expiresAt, key };
};

exports.list = () => repo.list();

exports.revoke = async (id, actorId = null) => {
  const ok = await repo.revoke(id);
  if (!ok) throw new AppError(404, 'Key not found or already revoked');
  await audit.log({ event: 'key_revoked', apiKeyId: actorId, detail: `id=${id}` });
};
