const test = require('node:test');
const assert = require('node:assert');
const { sha256, generateKey, safeEqualHex } = require('../src/utils/hash');

test('generateKey has prefix and is random', () => {
  const a = generateKey('fk_ro');
  const b = generateKey('fk_ro');
  assert.match(a, /^fk_ro_[0-9a-f]{64}$/);
  assert.notStrictEqual(a, b);
});

test('sha256 + safeEqualHex', () => {
  const h = sha256('abc');
  assert.strictEqual(h.length, 64);
  assert.ok(safeEqualHex(h, sha256('abc')));
  assert.ok(!safeEqualHex(h, sha256('abd')));
  assert.ok(!safeEqualHex(h, 'zz'));
});

// TODO: เพิ่ม integration test ของ auth/scope (ใช้ supertest + DB ทดสอบแยก)
