const router = require('express').Router();
const { requireScope } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const asyncHandler = require('../utils/asyncHandler');
const v = require('../validators/admin.validator');
const ctrl = require('../controllers/admin.controller');

router.use(requireScope('admin:keys'));

router.post('/keys', validate({ body: v.createKeyBody }), asyncHandler(ctrl.createKey));
router.get('/keys', asyncHandler(ctrl.listKeys));
router.post('/keys/:id/revoke', validate({ params: v.idParam }), asyncHandler(ctrl.revokeKey));

module.exports = router;
