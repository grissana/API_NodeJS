require('dotenv').config();
const { z } = require('zod');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  EXPOSURE_MODE: z.enum(['private', 'public']).default('private'),
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().positive().default(3000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

  DB_HOST: z.string().default('127.0.0.1'),
  DB_PORT: z.coerce.number().int().positive().default(3306),
  DB_NAME: z.string().min(1),
  DB_RO_USER: z.string().min(1),
  DB_RO_PASS: z.string().min(1),
  DB_RW_USER: z.string().min(1),
  DB_RW_PASS: z.string().min(1),
  DB_POOL_SIZE: z.coerce.number().int().min(1).max(50).default(10),

  CORS_ORIGINS: z.string().default(''),
  IP_ALLOWLIST: z.string().default('')
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:');
  for (const i of parsed.error.issues) console.error(` - ${i.path.join('.')}: ${i.message}`);
  process.exit(1); // ขาดค่าสำคัญ -> ไม่ยอมเริ่มทำงาน
}

const csv = (s) => s.split(',').map((x) => x.trim()).filter(Boolean);

module.exports = Object.freeze({
  ...parsed.data,
  CORS_ORIGINS: csv(parsed.data.CORS_ORIGINS),
  IP_ALLOWLIST: csv(parsed.data.IP_ALLOWLIST),
  isProd: parsed.data.NODE_ENV === 'production'
});
