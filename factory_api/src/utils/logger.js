const pino = require('pino');
const env = require('../config/env');

// ดูแบบอ่านง่ายตอนพัฒนา: npm run dev | npx pino-pretty
module.exports = pino({
  level: env.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'headers.authorization',
      '*.password',
      '*.key',
      '*.key_hash'
    ],
    censor: '[REDACTED]'
  }
});
