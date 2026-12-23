# คู่มือเพิ่ม API ใหม่ใน factory_api

คู่มือนี้อธิบายว่าเมื่อต้องการเพิ่ม API ใหม่ ต้องเพิ่มหรือแก้ไฟล์ไหนบ้าง โดยใช้ตัวอย่างเป็น API ข้อมูลเซนเซอร์ (`readings`)

---

## 1. โครงสร้างโปรเจกต์ (ไฟล์ใหม่ที่ต้องเพิ่มมีเครื่องหมาย ★)

```
factory_api/
├── src/
│   ├── config/
│   │   ├── env.js
│   │   ├── exposure.js
│   │   └── database.js
│   ├── middlewares/              # ไม่ต้องแก้ ใช้กับ route ใหม่ได้อัตโนมัติ
│   │   ├── security.js
│   │   ├── ipAllowlist.js
│   │   ├── rateLimit.js
│   │   ├── auth.js
│   │   ├── validate.js
│   │   ├── requestLogger.js
│   │   └── errorHandler.js
│   ├── routes/
│   │   ├── index.js              # แก้: ต่อ route ใหม่ (ข้อ 9)
│   │   ├── health.routes.js
│   │   ├── machines.routes.js
│   │   ├── admin.routes.js
│   │   └── readings.routes.js    # ★ ใหม่ (ข้อ 8)
│   ├── controllers/
│   │   ├── machines.controller.js
│   │   ├── admin.controller.js
│   │   └── readings.controller.js  # ★ ใหม่ (ข้อ 7)
│   ├── services/
│   │   ├── machines.service.js
│   │   ├── apiKeys.service.js    # แก้: เพิ่ม scope (ข้อ 3)
│   │   └── readings.service.js   # ★ ใหม่ (ข้อ 6)
│   ├── repositories/
│   │   ├── machines.repository.js
│   │   ├── apiKeys.repository.js
│   │   ├── auditLog.repository.js
│   │   └── readings.repository.js  # ★ ใหม่ (ข้อ 5)
│   ├── validators/
│   │   ├── machines.validator.js
│   │   ├── admin.validator.js
│   │   └── readings.validator.js   # ★ ใหม่ (ข้อ 4)
│   ├── utils/
│   │   ├── logger.js
│   │   ├── hash.js
│   │   ├── errors.js
│   │   └── asyncHandler.js
│   ├── app.js                    # ไม่ต้องแก้
│   └── server.js                 # ไม่ต้องแก้
├── scripts/                      # create-api-key.js, revoke-api-key.js
├── sql/                          # แก้: 01_schema.sql, 02_users_grants.sql (ข้อ 1-2)
├── deploy/                       # systemd, ufw, Caddy, cloudflared, backup
├── tests/                        # hash.test.js
└── .env.example, .gitignore, package.json, README.md
```

---

## 2. ภาพรวม: ต้องแตะไฟล์ไหนบ้าง

| ลำดับ | ไฟล์ | ทำอะไร |
|---|---|---|
| 1 | `sql/01_schema.sql` | สร้างตารางใหม่ |
| 2 | `sql/02_users_grants.sql` | ให้สิทธิ์ `factory_ro` / `factory_rw` กับตารางนั้น |
| 3 | `src/services/apiKeys.service.js` | เพิ่มชื่อ scope ใหม่ใน `ALLOWED_SCOPES` |
| 4 | `src/validators/readings.validator.js` (ใหม่) | กฎของข้อมูลขาเข้า |
| 5 | `src/repositories/readings.repository.js` (ใหม่) | SQL ทั้งหมด |
| 6 | `src/services/readings.service.js` (ใหม่) | logic ธุรกิจ |
| 7 | `src/controllers/readings.controller.js` (ใหม่) | รับ-ส่ง HTTP |
| 8 | `src/routes/readings.routes.js` (ใหม่) | กำหนด URL และ scope |
| 9 | `src/routes/index.js` | ต่อ route ใหม่เข้าระบบ |

ไฟล์ที่ **ไม่ต้องแก้**: `app.js`, `server.js` และ middlewares ทั้งหมด (auth, rate limit, error handler ใช้กับ route ใหม่ได้อัตโนมัติ)

### เส้นทางของ request

```
Client → security → requestLogger → ipAllowlist → globalLimiter → parse JSON
       → authFailLimiter → authenticate → requireScope → validate
       → controller → service → repository → MySQL
```

แต่ละชั้นรู้จักแค่ชั้นที่อยู่ติดกันด้านล่าง: **routes → controllers → services → repositories → ฐานข้อมูล**

---

## 3. ตัวอย่างโค้ดทีละไฟล์

### ข้อ 1-2: SQL

เพิ่มท้ายไฟล์ `sql/01_schema.sql` และ `sql/02_users_grants.sql`

```sql
CREATE TABLE IF NOT EXISTS sensor_readings (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  machine_id  INT UNSIGNED NOT NULL,
  value       DOUBLE NOT NULL,
  recorded_at DATETIME NOT NULL,
  KEY idx_machine_time (machine_id, recorded_at)
) ENGINE=InnoDB;

GRANT SELECT ON factory.sensor_readings TO 'factory_ro'@'localhost';
GRANT SELECT, INSERT ON factory.sensor_readings TO 'factory_rw'@'localhost';
```

ให้สิทธิ์เท่าที่จำเป็น (ตัวอย่างนี้ไม่มี UPDATE/DELETE) ถ้าลืม GRANT API จะขึ้น error `SELECT command denied`

### ข้อ 3: scope ใหม่

ใน `src/services/apiKeys.service.js`

```js
const ALLOWED_SCOPES = ['*', 'machines:read', 'machines:write', 'readings:read', 'readings:write', 'admin:keys'];
```

### ข้อ 4: validator

`src/validators/readings.validator.js`

```js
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
```

`.strict()` ปฏิเสธฟิลด์ที่ไม่รู้จัก

### ข้อ 5: repository

`src/repositories/readings.repository.js` เป็นที่เดียวที่เขียน SQL อ่านใช้ pool `ro` เขียนใช้ pool `rw`

```js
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
```

`limit` / `offset` ใส่ตรง ๆ ใน SQL ได้เพราะผ่าน zod เป็นจำนวนเต็มแล้ว และตรวจซ้ำอีกชั้น (เลี่ยงบั๊ก `LIMIT ?` ของ prepared statement)

### ข้อ 6: service

`src/services/readings.service.js` ตรวจเงื่อนไขธุรกิจ เช่น เครื่องต้องมีอยู่จริง

```js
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
```

### ข้อ 7: controller

`src/controllers/readings.controller.js`

```js
const service = require('../services/readings.service');

exports.list = async (req, res) => {
  const q = req.validated.query;
  res.json({ data: await service.list(q), limit: q.limit, offset: q.offset });
};

exports.create = async (req, res) => {
  res.status(201).json({ data: await service.create(req.validated.body) });
};
```

### ข้อ 8: routes

`src/routes/readings.routes.js`

```js
const router = require('express').Router();
const { requireScope } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const asyncHandler = require('../utils/asyncHandler');
const v = require('../validators/readings.validator');
const ctrl = require('../controllers/readings.controller');

router.get('/', requireScope('readings:read'), validate({ query: v.listQuery }), asyncHandler(ctrl.list));
router.post('/', requireScope('readings:write'), validate({ body: v.createBody }), asyncHandler(ctrl.create));

module.exports = router;
```

### ข้อ 9: ต่อเข้าระบบ

ใน `src/routes/index.js` เพิ่มบรรทัดเดียว ใต้บรรทัดของ machines

```js
router.use('/api/v1/readings', require('./readings.routes'));
```

ไม่ต้องใส่ `authenticate` เอง เพราะทุกอย่างใต้ `/api/v1` ผ่านด่านนั้นอยู่แล้ว

---

## 4. หลังเขียนโค้ดเสร็จ

1. **รัน SQL ใหม่** บนฐานข้อมูลที่ใช้อยู่ (รันเฉพาะส่วนที่เพิ่ม ไม่ต้องรันทั้งไฟล์ซ้ำ)

   ```powershell
   # Windows
   mysql -u root -p factory -e "CREATE TABLE ...; GRANT ...;"
   ```
   ```bash
   # Pi
   sudo mysql factory -e "CREATE TABLE ...; GRANT ...;"
   ```

2. **Restart API**
   - Windows: `Ctrl+C` แล้ว `npm.cmd start`
   - Pi: `sudo systemctl restart factory-api`

3. **สร้าง key ใหม่ที่มี scope ใหม่** เพราะ scope เก็บอยู่ใน key แต่ละตัว key เก่าจะเข้า `/readings` ไม่ได้ (ได้ 403) ยกเว้น key ที่มี scope `*`

   ```bash
   node scripts/create-api-key.js --name device-writer --scopes readings:read,readings:write --days 90
   ```

4. **ทดสอบ**

   ```bash
   call POST /api/v1/readings "$KEY" '{"machineId":1,"value":23.5}'      # ต้องได้ 201
   call GET  "/api/v1/readings?machineId=1" "$KEY"                       # ต้องได้ 200
   call GET  "/api/v1/readings?machineId=9999" "$KEY"                    # ต้องได้ 404
   call POST /api/v1/readings "$KEY" '{"machineId":1,"value":"abc"}'     # ต้องได้ 400
   ```

   (ฟังก์ชัน `call` / `Call` ดูวิธีสร้างได้ใน `TESTING.md` ข้อ 5.2)

---

## 5. ถ้าแค่เพิ่ม endpoint ให้ resource เดิม

เช่น `GET /api/v1/machines/:id/summary` ไม่ต้องสร้างไฟล์ใหม่ ให้เพิ่มฟังก์ชันในไฟล์เดิมของแต่ละชั้น:

1. `machines.repository.js` — เพิ่มฟังก์ชัน SQL
2. `machines.service.js` — เพิ่มฟังก์ชันที่เรียก repository
3. `machines.controller.js` — เพิ่ม handler
4. `machines.routes.js` — เพิ่มบรรทัด `router.get('/:id/summary', requireScope('machines:read'), ...)`

ใช้ scope เดิม (`machines:read`) จึงไม่ต้องสร้าง key ใหม่

---

## 6. หลักที่ต้องรักษา

| หลัก | เหตุผล |
|---|---|
| SQL อยู่ใน repository เท่านั้น และใช้ `?` เสมอ | กัน SQL injection ห้ามต่อ string จากข้อมูลที่ client ส่งมา |
| ทุก route ต้องมี `requireScope(...)` | ไม่ให้ key ทุกตัวเข้าได้ทุกอย่าง |
| ทุก route ที่รับ input ต้องมี `validate(...)` | ตรวจรูปแบบก่อนถึงฐานข้อมูล |
| อ่านใช้ `ro` เขียนใช้ `rw` | จำกัดความเสียหายถ้าโค้ดมีช่องโหว่ |
| ให้สิทธิ์ฐานข้อมูลเท่าที่จำเป็นต่อตาราง | ไม่ให้ `DELETE`/`DROP` ถ้าไม่จำเป็น |
| `SELECT` เฉพาะคอลัมน์ที่ต้องใช้ | ห้ามคืนข้อมูลลับ เช่น `key_hash` |
| ตารางที่โตเร็วต้องมี index ตามที่ค้นหา | กันช้าเมื่อข้อมูลเยอะ |
| กำหนดอายุข้อมูลของตารางที่โตเร็ว | ลบข้อมูลเก่าด้วย root เป็นระยะ (`factory_rw` ลบไม่ได้) |
| อัปเดต `README.md` และเอกสารโครงสร้าง | ให้เอกสารตรงกับโค้ด |

---

## 7. เช็กลิสต์ก่อน deploy

- [ ] สร้างตารางและ GRANT บนฐานข้อมูลจริงแล้ว
- [ ] เพิ่ม scope ใน `ALLOWED_SCOPES` แล้ว
- [ ] ทุก route มี `requireScope` และ `validate`
- [ ] ทดสอบครบ: 200/201, 400, 401, 403, 404
- [ ] key ที่สร้างให้อุปกรณ์มี scope ต่ำที่สุดและมีวันหมดอายุ
- [ ] restart API แล้ว และตรวจ `audit_logs` ไม่มีเหตุผิดปกติ
