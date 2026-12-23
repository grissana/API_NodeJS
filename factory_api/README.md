# factory_api

Express + MySQL API สำหรับ Raspberry Pi รองรับ 2 โหมดผ่าน `EXPOSURE_MODE`

| | private (Tailscale) | public (อินเทอร์เน็ต) |
|---|---|---|
| Rate limit | 300/นาที | 60/นาที |
| ล็อก auth ผิดซ้ำ | 20/15 นาที | 5/15 นาที |
| API key ต้องมีวันหมดอายุ | ไม่ | ใช่ |
| HTTPS บังคับ + HSTS | ไม่ | ใช่ |
| Admin API (`/api/v1/admin`) | เปิด | ปิด (ใช้ CLI) |

## ติดตั้งบน Pi

```bash
npm ci --omit=dev
cp .env.example .env && chmod 600 .env     # แก้ค่าใน .env
sudo mysql < sql/01_schema.sql
# แก้รหัสผ่านใน sql/02_users_grants.sql ให้ตรงกับ .env แล้ว
sudo mysql < sql/02_users_grants.sql
sudo bash deploy/ufw-private.sh
node scripts/create-api-key.js --name admin --scopes '*'                       # key แอดมิน (เก็บไว้ให้ดี)
node scripts/create-api-key.js --name mobile --scopes machines:read --days 90  # key มือถือ
sudo cp deploy/factory-api.service /etc/systemd/system/ && sudo systemctl enable --now factory-api
```

เรียกผ่าน Tailscale: `tailscale serve --bg 3000` แล้วเรียก `https://<pi>.<tailnet>.ts.net/api/v1/machines`
พร้อม header `Authorization: Bearer <key>`

## Endpoints

- `GET /health`, `GET /health/ready` (ไม่ต้อง auth)
- `GET /api/v1/machines` (`machines:read`) query: `limit, offset, status`
- `GET /api/v1/machines/:id` (`machines:read`)
- `POST /api/v1/machines`, `PATCH /api/v1/machines/:id` (`machines:write`)
- `POST/GET /api/v1/admin/keys`, `POST /api/v1/admin/keys/:id/revoke` (`admin:keys`, เฉพาะ private mode)

## เปิดสู่อินเทอร์เน็ตภายหลัง

1. เลือก Cloudflare Tunnel (`deploy/cloudflared.example.yml`) หรือ Caddy (`deploy/Caddyfile.example`) อย่า port-forward เข้า Node ตรงๆ
2. `.env`: `EXPOSURE_MODE=public`, ตั้ง `CORS_ORIGINS` / `IP_ALLOWLIST` ถ้าจำเป็น
3. `sudo bash deploy/ufw-public.sh tunnel` (หรือ `caddy`)
4. ออก key ใหม่สำหรับ public (ต้องมี `--days`, scope ต่ำสุด) และ revoke key ชุด private ที่ไม่ใช้
5. `npm run audit`, ทดสอบ lockout, ตรวจ backup (`deploy/backup.sh`)

## TODO รวม (ค้นหาคำว่า TODO ในโค้ด)

- คอลัมน์ตาราง `machines` จริง: `sql/01_schema.sql`, `machines.repository.js`, `machines.validator.js`
- scope เพิ่มเติม: `apiKeys.service.js`
- CIDR ใน IP allowlist, integration tests, backup ไปที่อื่น, path/user ใน systemd


factory_api/
├── src/
│   ├── config/
│   │   ├── env.js
│   │   ├── exposure.js
│   │   └── database.js
│   ├── middlewares/
│   │   ├── security.js
│   │   ├── ipAllowlist.js
│   │   ├── rateLimit.js
│   │   ├── auth.js
│   │   ├── validate.js
│   │   ├── requestLogger.js
│   │   └── errorHandler.js
│   ├── routes/
│   │   ├── index.js
│   │   ├── health.routes.js
│   │   ├── machines.routes.js
│   │   └── admin.routes.js
│   ├── controllers/
│   │   ├── machines.controller.js
│   │   └── admin.controller.js
│   ├── services/
│   │   ├── machines.service.js
│   │   └── apiKeys.service.js
│   ├── repositories/
│   │   ├── machines.repository.js
│   │   ├── apiKeys.repository.js
│   │   └── auditLog.repository.js
│   ├── validators/
│   │   ├── machines.validator.js
│   │   └── admin.validator.js
│   ├── utils/
│   │   ├── logger.js
│   │   ├── hash.js
│   │   ├── errors.js
│   │   └── asyncHandler.js
│   ├── app.js
│   └── server.js
├── scripts/        create-api-key.js, revoke-api-key.js
├── sql/            01_schema.sql, 02_users_grants.sql
├── deploy/         systemd, ufw, Caddy, cloudflared, backup
├── tests/          hash.test.js
├── .env.example, .gitignore, package.json, README.md