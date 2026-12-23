const rateLimit = require('express-rate-limit');
const exposure = require('../config/exposure');

const common = { standardHeaders: 'draft-7', legacyHeaders: false };

// จำกัดทุก request ต่อ IP
exports.globalLimiter = rateLimit({
  ...common,
  windowMs: exposure.rateLimit.windowMs,
  limit: exposure.rateLimit.limit,
  message: { error: 'Too many requests' }
});

// นับเฉพาะ request ที่ล้มเหลว (401/403) -> กัน brute-force key
// ต้องวางก่อน authenticate
exports.authFailLimiter = rateLimit({
  ...common,
  windowMs: exposure.authFailLimit.windowMs,
  limit: exposure.authFailLimit.limit,
  skipSuccessfulRequests: true,
  requestWasSuccessful: (req, res) => ![401, 403].includes(res.statusCode),
  message: { error: 'Too many failed attempts, try again later' }
});