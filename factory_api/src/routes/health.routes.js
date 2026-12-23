const router = require('express').Router();
const db = require('../config/database');

// ไม่ต้อง auth และตอบน้อยที่สุด (ห้ามเปิดเผยเวอร์ชัน/รายละเอียด DB)
router.get('/', (req, res) => res.json({ status: 'ok' }));

router.get('/ready', async (req, res) => {
  try {
    await db.ping();
    res.json({ status: 'ok' });
  } catch {
    res.status(503).json({ status: 'unavailable' });
  }
});

module.exports = router;
