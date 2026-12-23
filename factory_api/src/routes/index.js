const router = require('express').Router();
const exposure = require('../config/exposure');
const { authenticate } = require('../middlewares/auth');
const { authFailLimiter } = require('../middlewares/rateLimit');

router.use('/health', require('./health.routes'));

// ทุกอย่างใต้ /api/v1 ต้องผ่าน limiter (นับ auth ล้มเหลว) -> authenticate
router.use('/api/v1', authFailLimiter, authenticate);
router.use('/api/v1/machines', require('./machines.routes'));

// public mode: ปิด admin API (จัดการ key ผ่าน CLI บนเครื่อง Pi เท่านั้น)
if (exposure.adminRoutes) {
  router.use('/api/v1/admin', require('./admin.routes'));
}

module.exports = router;
