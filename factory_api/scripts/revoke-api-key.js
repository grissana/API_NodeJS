// ใช้: node scripts/revoke-api-key.js --id 3
const { parseArgs } = require('node:util');
const service = require('../src/services/apiKeys.service');
const db = require('../src/config/database');

(async () => {
  const { values } = parseArgs({ options: { id: { type: 'string' } } });
  const id = Number(values.id);
  if (!Number.isInteger(id) || id <= 0) {
    console.error('Usage: node scripts/revoke-api-key.js --id <number>');
    process.exit(1);
  }
  await service.revoke(id);
  console.log(`Key ${id} revoked.`);
})()
  .catch((e) => { console.error('Error:', e.message); process.exitCode = 1; })
  .finally(() => db.close());
