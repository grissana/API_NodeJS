const router = require('express').Router();
const { requireScope } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const asyncHandler = require('../utils/asyncHandler');
const v = require('../validators/machines.validator');
const ctrl = require('../controllers/machines.controller');

// authenticate ถูกใส่ไว้แล้วที่ routes/index.js
router.get('/', requireScope('machines:read'), validate({ query: v.listQuery }), asyncHandler(ctrl.list));
router.get('/:id', requireScope('machines:read'), validate({ params: v.idParam }), asyncHandler(ctrl.get));
router.post('/', requireScope('machines:write'), validate({ body: v.createBody }), asyncHandler(ctrl.create));
router.patch(
  '/:id',
  requireScope('machines:write'),
  validate({ params: v.idParam, body: v.updateBody }),
  asyncHandler(ctrl.update)
);

// TODO: เพิ่ม route อื่น เช่น GET /:id/readings (ข้อมูลเซนเซอร์) เมื่อมีตารางแล้ว

module.exports = router;
