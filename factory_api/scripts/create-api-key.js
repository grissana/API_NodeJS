// ใช้: node scripts/create-api-key.js --name "mobile-readonly" --scopes machines:read --days 90
const { parseArgs } = require('node:util');
const service = require('../src/services/apiKeys.service');
const db = require('../src/config/database');

(async () => {
  const { values } = parseArgs({
    options: {
      name: { type: 'string' },
      scopes: { type: 'string' }, // คั่นด้วย comma
      days: { type: 'string' }
    }
  });
  if (!values.name || !values.scopes) {
    console.error('Usage: node scripts/create-api-key.js --name <name> --scopes <a,b> [--days <n>]');
    process.exit(1);
  }
  const result = await service.create({
    name: values.name,
    scopes: values.scopes.split(',').map((s) => s.trim()),
    expiresInDays: values.days ? Number(values.days) : undefined
  });
  console.log('\nAPI key created (shown only once, store it in a password manager):\n');
  console.log(`  id:      ${result.id}`);
  console.log(`  name:    ${result.name}`);
  console.log(`  scopes:  ${result.scopes.join(',')}`);
  console.log(`  expires: ${result.expiresAt ? result.expiresAt.toISOString() : 'never'}`);
  console.log(`  key:     ${result.key}\n`);
})()
  .catch((e) => { console.error('Error:', e.message); process.exitCode = 1; })
  .finally(() => db.close());
