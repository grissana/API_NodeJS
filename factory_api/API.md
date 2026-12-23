เพิ่มได้ที่ 6 ชั้น ตามลำดับ routes → controllers → services → repositories → validators → SQL โดยแต่ละไฟล์รับผิดชอบงานเดียว ผมยกตัวอย่างเป็น API ข้อมูลเซนเซอร์ (readings) เพราะเป็นอันที่น่าจะเพิ่มเป็นลำดับต่อไป

ภาพรวม: ต้องแตะไฟล์ไหนบ้าง
ลำดับ	ไฟล์	ทำอะไร
1	sql/01_schema.sql	สร้างตารางใหม่
2	sql/02_users_grants.sql	ให้สิทธิ์ factory_ro / factory_rw กับตารางนั้น
3	src/services/apiKeys.service.js	เพิ่มชื่อ scope ใหม่ใน ALLOWED_SCOPES
4	src/validators/readings.validator.js (ไฟล์ใหม่)	กฎของข้อมูลขาเข้า
5	src/repositories/readings.repository.js (ไฟล์ใหม่)	SQL ทั้งหมด
6	src/services/readings.service.js (ไฟล์ใหม่)	logic ธุรกิจ
7	src/controllers/readings.controller.js (ไฟล์ใหม่)	รับ-ส่ง HTTP
8	src/routes/readings.routes.js (ไฟล์ใหม่)	กำหนด URL และ scope
9	src/routes/index.js	ต่อ route ใหม่เข้าระบบ

ไฟล์ที่ ไม่ต้องแก้: app.js, server.js, middlewares ทั้งหมด (auth, rate limit, error handler ใช้กับ route ใหม่ได้อัตโนมัติ)

ตัวอย่างโค้ด

1-2. SQL (เพิ่มท้ายไฟล์ 01_schema.sql และ 02_users_grants.sql)

sql
CREATE TABLE IF NOT EXISTS sensor_readings (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  machine_id  INT UNSIGNED NOT NULL,
  value       DOUBLE NOT NULL,
  recorded_at DATETIME NOT NULL,
  KEY idx_machine_time (machine_id, recorded_at)
) ENGINE=InnoDB;

GRANT SELECT ON factory.sensor_readings TO 'factory_ro'@'localhost';
GRANT SELECT, INSERT ON factory.sensor_readings TO 'factory_rw'@'localhost';

ให้สิทธิ์เท่าที่จำเป็น (ตัวอย่างนี้ไม่มี UPDATE/DELETE) ถ้าลืม GRANT API จะขึ้น error SELECT command denied

3. scope ใหม่ ใน apiKeys.service.js

js
const ALLOWED_SCOPES = ['*', 'machines:read', 'machines:write', 'readings:read', 'readings:write', 'admin:keys'];

4. validator

js
const { z } = require('zod');

exports.listQuery = z.object({
  machineId: z.coerce.number().int().positive(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
  offset: z.coerce.number().int().min(0).default(0)
}).strict();

exports.createBody = z.object({
  machineId: z.number().int().positive(),
  value: z.number().finite(),
  recordedAt: z.coerce.date().optional()
}).strict();

5. repository (ที่เดียวที่เขียน SQL ใช้ ro อ่าน rw เขียน)

js
const { ro, rw } = require('../config/database');

exports.list = async ({ machineId, limit, offset }) => {
  const lim = Number(limit), off = Number(offset);
  if (!Number.isInteger(lim) || !Number.isInteger(off)) throw new Error('invalid paging');
  const [rows] = await ro.execute(
    `SELECT id, machine_id, value, recorded_at FROM sensor_readings
      WHERE machine_id = ? ORDER BY recorded_at DESC LIMIT ${lim} OFFSET ${off}`,
    [machineId]
  );
  return rows;
};

exports.create = async ({ machineId, value, recordedAt }) => {
  const [r] = await rw.execute(
    'INSERT INTO sensor_readings (machine_id, value, recorded_at) VALUES (?, ?, ?)',
    [machineId, value, recordedAt ?? new Date()]
  );
  return r.insertId;
};

6. service (ตรวจเงื่อนไข เช่น เครื่องต้องมีอยู่จริง)

js
const repo = require('../repositories/readings.repository');
const machines = require('./machines.service');

exports.list = async (query) => {
  await machines.get(query.machineId);          // ไม่มีเครื่อง -> 404 อัตโนมัติ
  return repo.list(query);
};

exports.create = async (data) => {
  await machines.get(data.machineId);
  return { id: await repo.create(data) };
};

7. controller

js
const service = require('../services/readings.service');

exports.list = async (req, res) => {
  const q = req.validated.query;
  res.json({ data: await service.list(q), limit: q.limit, offset: q.offset });
};

exports.create = async (req, res) => {
  res.status(201).json({ data: await service.create(req.validated.body) });
};

8. routes

js
const router = require('express').Router();
const { requireScope } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const asyncHandler = require('../utils/asyncHandler');
const v = require('../validators/readings.validator');
const ctrl = require('../controllers/readings.controller');

router.get('/', requireScope('readings:read'), validate({ query: v.listQuery }), asyncHandler(ctrl.list));
router.post('/', requireScope('readings:write'), validate({ body: v.createBody }), asyncHandler(ctrl.create));

module.exports = router;

9. ต่อเข้าระบบ ใน src/routes/index.js เพิ่มบรรทัดเดียว ใต้บรรทัดของ machines

js
router.use('/api/v1/readings', require('./readings.routes'));

ไม่ต้องใส่ authenticate เอง เพราะ /api/v1 ทั้งหมดผ่านด่านนั้นอยู่แล้ว

หลังเขียนโค้ดเสร็จ
รัน SQL ใหม่ บนฐานข้อมูลที่ใช้อยู่ (รันเฉพาะส่วนที่เพิ่ม ไม่ต้องรันทั้งไฟล์ซ้ำ) บน Pi: sudo mysql factory -e "CREATE TABLE ...; GRANT ...;"
Restart API (Windows: Ctrl+C แล้ว npm.cmd start / Pi: sudo systemctl restart factory-api)
สร้าง key ใหม่ที่มี scope ใหม่ เพราะ scope เก็บอยู่ใน key แต่ละตัว key เก่าจะเข้า /readings ไม่ได้ (ได้ 403) ยกเว้น key ที่มี scope *
bash
node scripts/create-api-key.js --name device-writer --scopes readings:read,readings:write --days 90
ทดสอบ
bash
call POST /api/v1/readings "$KEY" '{"machineId":1,"value":23.5}'      # 201
call GET  "/api/v1/readings?machineId=1" "$KEY"                       # 200
call GET  "/api/v1/readings?machineId=9999" "$KEY"                    # 404
call POST /api/v1/readings "$KEY" '{"machineId":1,"value":"abc"}'     # 400
ถ้าแค่เพิ่ม endpoint ให้ resource เดิม

เช่น GET /api/v1/machines/:id/summary ไม่ต้องสร้างไฟล์ใหม่ เพิ่มฟังก์ชันในไฟล์เดิมของชั้นนั้น ๆ ได้เลย: repository (SQL) → service → controller → บรรทัด router.get('/:id/summary', ...) ใน machines.routes.js ใช้ scope machines:read เดิม

หลักที่ต้องรักษา
SQL อยู่ใน repository เท่านั้น และใช้ ? เสมอ ห้ามต่อ string จากข้อมูลที่ client ส่งมา
ทุก route ต้องมี requireScope(...) และ validate(...) ถ้ารับ input
อ่านใช้ ro เขียนใช้ rw ไม่ต้องขอสิทธิ์เพิ่มให้ user ถ้าไม่จำเป็น
ห้ามคืนข้อมูลลับ เช่น key_hash ในผลลัพธ์ ให้ SELECT เฉพาะคอลัมน์ที่ต้องใช้
ตารางที่โตเร็ว (เช่น เซนเซอร์) ต้องมี index ตามที่ค้นหา และควรกำหนดอายุข้อมูล (ลบข้อมูลเก่าด้วย root เป็นระยะ เพราะ factory_rw ลบไม่ได้)
อัปเดต README.md และสเปรดชีตโครงสร้างด้วย เพื่อให้เอกสารตรงกับโค้ด

ถ้าบอกได้ว่าจะเพิ่ม API เกี่ยวกับอะไร (เช่น ข้อมูลเซนเซอร์, แจ้งเตือน, สรุปรายวัน) พร้อมโครงสร้างตารางที่มี ผมช่วยเขียนไฟล์ครบทั้งชุดให้ตรงกับของจริงได้เลยครับ