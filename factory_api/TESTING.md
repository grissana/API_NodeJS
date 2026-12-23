# คู่มือทดสอบ factory_api

คู่มือนี้อธิบายวิธีทดสอบ API ทีละขั้น พร้อมบอกว่าแต่ละคำสั่งทำอะไร และผลที่ถูกต้องควรเป็นอย่างไร
ทุกขั้นมีคำสั่งสองแบบ: **Windows (PowerShell + XAMPP)** และ **Linux (Raspberry Pi + MariaDB)**

---

## สารบัญ

1. [ความแตกต่างหลักระหว่าง Windows และ Pi](#1-ความแตกต่างหลักระหว่าง-windows-และ-pi)
2. [เตรียมเครื่อง](#2-เตรียมเครื่อง)
3. [สร้างฐานข้อมูลและ user](#3-สร้างฐานข้อมูลและ-user)
4. [ตั้งค่า .env และเริ่ม API](#4-ตั้งค่า-env-และเริ่ม-api)
5. [เตรียมเครื่องมือยิง request](#5-เตรียมเครื่องมือยิง-request)
6. [สร้าง API key](#6-สร้าง-api-key)
7. [ชุดทดสอบหลัก](#7-ชุดทดสอบหลัก)
8. [ทดสอบ revoke key](#8-ทดสอบ-revoke-key)
9. [ทดสอบ rate limit](#9-ทดสอบ-rate-limit)
10. [ตรวจ audit log](#10-ตรวจ-audit-log)
11. [ทดสอบ admin API (private mode)](#11-ทดสอบ-admin-api-private-mode)
12. [ทดสอบ public mode](#12-ทดสอบ-public-mode)
13. [ทดสอบเฉพาะบน Pi: firewall, Tailscale, systemd](#13-ทดสอบเฉพาะบน-pi-firewall-tailscale-systemd)
14. [ล้างข้อมูลทดสอบ](#14-ล้างข้อมูลทดสอบ)
15. [แก้ปัญหาที่พบบ่อย](#15-แก้ปัญหาที่พบบ่อย)
16. [ตารางเทียบคำสั่ง Windows / Linux](#16-ตารางเทียบคำสั่ง-windows--linux)

---

## ผลที่ถูกต้อง (ดูสรุปก่อน)

| ทดสอบ | ผลที่ควรได้ | พิสูจน์อะไร |
|---|---|---|
| `GET /health` | 200 | โปรแกรมทำงาน |
| `GET /health/ready` | 200 | ต่อฐานข้อมูลได้ทั้ง 2 user |
| `GET /api/v1/machines` ไม่มี key | 401 | บังคับต้องมี key |
| GET ด้วย key อ่านอย่างเดียว | 200 | key ใช้ได้ |
| POST / PATCH ด้วย key อ่านอย่างเดียว | 403 | scope แยกสิทธิ์ได้ |
| POST ด้วย key เขียนได้ | 201 | เขียนฐานข้อมูลได้ |
| PATCH ด้วย key เขียนได้ | 200 | แก้ข้อมูลได้ |
| POST ข้อมูลผิดรูปแบบ | 400 | validation ทำงาน |
| PATCH body ว่าง | 400 | กันการแก้ที่ไม่มีอะไรเปลี่ยน |
| GET เครื่องที่ไม่มี | 404 | จัดการกรณีไม่พบข้อมูล |
| ใช้ key ที่ revoke แล้ว | 401 | ยกเลิก key ได้ทันที |
| ส่ง key ผิดซ้ำ ๆ | 401 หลายครั้ง แล้วเป็น 429 | rate limit กัน brute-force |

---

## 1. ความแตกต่างหลักระหว่าง Windows และ Pi

| เรื่อง | Windows (PowerShell + XAMPP) | Linux (Raspberry Pi) |
|---|---|---|
| เข้าฐานข้อมูลแบบ root | `mysql -u root` (XAMPP ไม่มีรหัสผ่านเป็นค่าเริ่มต้น) | `sudo mysql` (ล็อกอินผ่าน socket ไม่ต้องใช้รหัส) |
| หาโปรแกรม `mysql` ไม่เจอ | ต้องเพิ่ม PATH: `$env:Path += ";C:\xampp\mysql\bin"` (ทำใหม่ทุกครั้งที่เปิดหน้าต่าง) | ติดตั้งแล้วใช้ได้เลย |
| รัน SQL จากไฟล์ | `mysql -u root -e "source sql/01_schema.sql"` | `sudo mysql < sql/01_schema.sql` |
| ยิง HTTP | `curl.exe` หรือฟังก์ชัน `Call` | `curl` |
| รัน npm | `npm.cmd start` (ถ้า `npm start` ติด execution policy) | `npm start` |
| ตัวแปร | `$KEY_RO = "..."` (**ไม่แยกตัวพิมพ์ใหญ่เล็ก**) | `KEY_RO="..."` (แยกตัวพิมพ์ใหญ่เล็ก) |
| รันตลอดเวลา | เปิดหน้าต่างค้างไว้ | systemd (`systemctl`) |
| Firewall | Windows Firewall (ไม่ต้องตั้งเมื่อ `HOST=127.0.0.1`) | `ufw` |

> **กับดักของ PowerShell:** `$RO` กับ `$ro` เป็นตัวแปรตัวเดียวกัน ถ้าใช้ชื่อซ้ำกัน ค่าจะทับกัน (เคยเกิดมาแล้ว: รหัสผ่านฐานข้อมูลถูกส่งไปเป็น API key)
> ในคู่มือนี้ใช้ชื่อ `$ro`/`$rw` สำหรับรหัสผ่านฐานข้อมูล และ `$KEY_RO`/`$KEY_RW` สำหรับ API key เพื่อไม่ให้ชนกัน

---

## 2. เตรียมเครื่อง

### 2.1 ตรวจเครื่องมือ

**Windows**
```powershell
node -v
$env:Path += ";C:\xampp\mysql\bin"
mysql --version
```

**Linux (Pi)**
```bash
node -v
mariadb --version
sudo systemctl status mariadb --no-pager
```

| คำสั่ง | ทำอะไร |
|---|---|
| `node -v` | แสดงเวอร์ชัน Node.js ต้อง 18.3 ขึ้นไป |
| `$env:Path += ";..."` | เพิ่มโฟลเดอร์ที่มี `mysql.exe` เข้า PATH ของหน้าต่างนี้ จะได้พิมพ์ `mysql` ได้เลย |
| `mysql --version` / `mariadb --version` | ตรวจว่าโปรแกรมฐานข้อมูลติดตั้งแล้ว |
| `systemctl status mariadb` | ตรวจว่า service ฐานข้อมูลกำลังทำงาน (`active (running)`) |

บน Windows ต้องเปิด **XAMPP Control Panel** แล้วกด **Start** ที่ MySQL ให้เป็นสีเขียวก่อน

### 2.2 ติดตั้ง dependencies

**Windows**
```powershell
cd C:\Users\<ชื่อคุณ>\Downloads\factory_api\factory_api
npm.cmd install
```

**Linux (Pi)**
```bash
cd /opt/factory_api
npm ci --omit=dev
```

| คำสั่ง | ทำอะไร |
|---|---|
| `npm install` | ติดตั้งแพ็กเกจตาม `package.json` (เหมาะกับตอนพัฒนา) |
| `npm ci --omit=dev` | ติดตั้งตาม `package-lock.json` เป๊ะ ๆ และข้ามแพ็กเกจสำหรับพัฒนา (เหมาะกับเครื่องใช้งานจริง) |

---

## 3. สร้างฐานข้อมูลและ user

### 3.1 สร้างตาราง

**Windows**
```powershell
mysql -u root --default-character-set=utf8mb4 -e "source sql/01_schema.sql"
mysql -u root -e "SHOW TABLES FROM factory;"
```

**Linux (Pi)**
```bash
sudo mysql < sql/01_schema.sql
sudo mysql -e "SHOW TABLES FROM factory;"
```

ผลที่ถูกต้อง: เห็น 3 ตาราง `api_keys`, `audit_logs`, `machines`

| ส่วนของคำสั่ง | ทำอะไร |
|---|---|
| `-u root` | เข้าด้วย user root |
| `-e "..."` | สั่งรันคำสั่ง SQL แล้วออกทันที |
| `source ไฟล์.sql` / `< ไฟล์.sql` | รันคำสั่ง SQL ทั้งหมดที่อยู่ในไฟล์ |
| `--default-character-set=utf8mb4` | ให้อ่านไฟล์เป็น UTF-8 (กันภาษาไทยในคอมเมนต์เพี้ยน) |
| `SHOW TABLES FROM factory;` | แสดงรายการตารางในฐานข้อมูล `factory` |

ถ้า root ตั้งรหัสผ่านไว้ ให้เติม `-p` (จะถามรหัส) เช่น `mysql -u root -p -e "..."`

### 3.2 สร้าง user พร้อมรหัสผ่านสุ่ม และให้สิทธิ์น้อยที่สุด

**Windows**
```powershell
$ro = -join ((48..57)+(65..90)+(97..122) | Get-Random -Count 24 | ForEach-Object {[char]$_})
$rw = -join ((48..57)+(65..90)+(97..122) | Get-Random -Count 24 | ForEach-Object {[char]$_})

$sql = "CREATE USER IF NOT EXISTS 'factory_ro'@'localhost' IDENTIFIED BY '$ro'; " +
       "ALTER USER 'factory_ro'@'localhost' IDENTIFIED BY '$ro'; " +
       "CREATE USER IF NOT EXISTS 'factory_rw'@'localhost' IDENTIFIED BY '$rw'; " +
       "ALTER USER 'factory_rw'@'localhost' IDENTIFIED BY '$rw'; " +
       "REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'factory_ro'@'localhost'; " +
       "REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'factory_rw'@'localhost'; " +
       "GRANT SELECT ON factory.machines TO 'factory_ro'@'localhost'; " +
       "GRANT SELECT, INSERT, UPDATE ON factory.machines TO 'factory_rw'@'localhost'; " +
       "GRANT SELECT, INSERT, UPDATE ON factory.api_keys TO 'factory_rw'@'localhost'; " +
       "GRANT INSERT ON factory.audit_logs TO 'factory_rw'@'localhost'; " +
       "FLUSH PRIVILEGES;"
mysql -u root -e $sql

"DB_RO_PASS=$ro"
"DB_RW_PASS=$rw"
```

**Linux (Pi)**
```bash
RO=$(openssl rand -hex 16)
RW=$(openssl rand -hex 16)

sudo mysql <<EOF
CREATE USER IF NOT EXISTS 'factory_ro'@'localhost' IDENTIFIED BY '$RO';
ALTER USER 'factory_ro'@'localhost' IDENTIFIED BY '$RO';
CREATE USER IF NOT EXISTS 'factory_rw'@'localhost' IDENTIFIED BY '$RW';
ALTER USER 'factory_rw'@'localhost' IDENTIFIED BY '$RW';
REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'factory_ro'@'localhost';
REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'factory_rw'@'localhost';
GRANT SELECT ON factory.machines TO 'factory_ro'@'localhost';
GRANT SELECT, INSERT, UPDATE ON factory.machines TO 'factory_rw'@'localhost';
GRANT SELECT, INSERT, UPDATE ON factory.api_keys TO 'factory_rw'@'localhost';
GRANT INSERT ON factory.audit_logs TO 'factory_rw'@'localhost';
FLUSH PRIVILEGES;
EOF

echo "DB_RO_PASS=$RO"
echo "DB_RW_PASS=$RW"
```

**คัดลอกสองบรรทัดสุดท้ายเก็บไว้ทันที** เพราะต้องใส่ใน `.env` และดูย้อนหลังไม่ได้

| ส่วนของคำสั่ง | ทำอะไร |
|---|---|
| `Get-Random -Count 24` / `openssl rand -hex 16` | สุ่มรหัสผ่านที่เป็นตัวอักษรกับตัวเลขล้วน (เลี่ยงอักขระพิเศษที่ทำให้ `.env` เพี้ยน) |
| `CREATE USER IF NOT EXISTS` | สร้าง user ถ้ายังไม่มี |
| `ALTER USER ... IDENTIFIED BY` | ตั้งรหัสผ่านใหม่ (ใช้ได้แม้ user มีอยู่แล้ว) |
| `REVOKE ALL PRIVILEGES, GRANT OPTION` | **ล้างสิทธิ์เดิมทั้งหมด** กันกรณี user เคยมีสิทธิ์เกินจำเป็น |
| `GRANT SELECT ON factory.machines` | ให้สิทธิ์อ่านตารางเดียว |
| `GRANT ... ON factory.api_keys` | ให้ `factory_rw` อ่าน/เพิ่ม/แก้ key ได้ (ไม่มีสิทธิ์ลบ) |
| `FLUSH PRIVILEGES` | ให้ฐานข้อมูลโหลดสิทธิ์ใหม่ทันที |

### 3.3 ตรวจสิทธิ์ (สำคัญที่สุดด้านความปลอดภัย)

**Windows**
```powershell
mysql -u root -e "SHOW GRANTS FOR 'factory_ro'@'localhost'; SHOW GRANTS FOR 'factory_rw'@'localhost';"
```

**Linux (Pi)**
```bash
sudo mysql -e "SHOW GRANTS FOR 'factory_ro'@'localhost'; SHOW GRANTS FOR 'factory_rw'@'localhost';"
```

ผลที่ถูกต้อง:

```
factory_ro:  GRANT USAGE ON *.*            ← ต้องเป็น USAGE เท่านั้น (แปลว่าไม่มีสิทธิ์ระดับเซิร์ฟเวอร์)
             GRANT SELECT ON `factory`.`machines`

factory_rw:  GRANT USAGE ON *.*
             GRANT SELECT, INSERT, UPDATE ON `factory`.`machines`
             GRANT SELECT, INSERT, UPDATE ON `factory`.`api_keys`
             GRANT INSERT ON `factory`.`audit_logs`
```

**ผิดปกติถ้าเห็น** `SELECT ON *.*` หรือ `CREATE`, `FILE`, `DELETE`, `DROP` — แปลว่า user มีสิทธิ์เกิน ให้รันขั้น 3.2 ซ้ำ

### 3.4 ตรวจว่าฐานข้อมูลไม่เปิดออกนอกเครื่อง

**Windows**
```powershell
netstat -ano | findstr :3306
```

**Linux (Pi)**
```bash
sudo ss -tlnp | grep 3306
```

ผลที่ถูกต้อง: เห็น `127.0.0.1:3306` เท่านั้น ถ้าเห็น `0.0.0.0:3306` หรือ `*:3306` แปลว่าเครื่องอื่นในเครือข่ายต่อเข้ามาได้
แก้โดยตั้ง `bind-address = 127.0.0.1` (Windows: `C:\xampp\mysql\bin\my.ini` ใต้ `[mysqld]` / Pi: `/etc/mysql/mariadb.conf.d/50-server.cnf`) แล้ว restart ฐานข้อมูล

### 3.5 ทดสอบล็อกอินตรง ๆ ก่อนรัน API

**Windows**
```powershell
mysql -u factory_ro --password=$ro factory -e "SELECT 1"
mysql -u factory_rw --password=$rw factory -e "SELECT 1"
```

**Linux (Pi)**
```bash
mysql -u factory_ro -p"$RO" factory -e "SELECT 1"
mysql -u factory_rw -p"$RW" factory -e "SELECT 1"
```

ผลที่ถูกต้อง: ได้ตาราง `1` ทั้งสองคำสั่ง ถ้าขึ้น `Access denied` แปลว่ารหัสผ่านไม่ตรงหรือ user ยังไม่ถูกสร้าง

---

## 4. ตั้งค่า .env และเริ่ม API

### 4.1 สร้างและแก้ `.env`

**Windows**
```powershell
copy .env.example .env
notepad .env
```

**Linux (Pi)**
```bash
cp .env.example .env
chmod 600 .env
nano .env
```

ค่าที่ต้องใส่ (ไม่ใส่เครื่องหมายคำพูด ไม่มีช่องว่างท้ายบรรทัด):

```
NODE_ENV=production
EXPOSURE_MODE=private
HOST=127.0.0.1
PORT=3000
DB_HOST=127.0.0.1
DB_NAME=factory
DB_RO_USER=factory_ro
DB_RO_PASS=<รหัสที่สุ่มได้>
DB_RW_USER=factory_rw
DB_RW_PASS=<รหัสที่สุ่มได้>
```

| ส่วนของคำสั่ง | ทำอะไร |
|---|---|
| `copy` / `cp` | คัดลอกแม่แบบเป็นไฟล์จริง |
| `chmod 600 .env` | ให้เจ้าของไฟล์เท่านั้นอ่านได้ (Pi) |
| `HOST=127.0.0.1` | ให้ API รับเฉพาะการเชื่อมต่อจากเครื่องตัวเอง |
| `EXPOSURE_MODE=private` | ใช้กฎแบบผ่อนปรน เหมาะกับใช้ผ่าน Tailscale |

ตรวจว่าไฟล์ชื่อ `.env` จริง ไม่ใช่ `.env.txt` (Windows มักซ่อนนามสกุล): `dir -Force .env*`

### 4.2 เริ่ม API

**Windows**
```powershell
npm.cmd start
```

**Linux (Pi)** — ทดสอบด้วยมือก่อน
```bash
npm start
```

ผลที่ถูกต้อง: เห็น log `"msg":"factory_api started"` แล้วโปรแกรมค้างรออยู่ (ปล่อยไว้ แล้วเปิดหน้าต่างใหม่เพื่อทดสอบต่อ)

| ข้อความที่อาจเจอ | ความหมาย |
|---|---|
| `Invalid environment configuration` | `.env` ขาดค่าสำคัญ ดูบรรทัดที่บอกชื่อตัวแปร |
| `Access denied for user 'factory_ro'` | รหัสผ่านใน `.env` ไม่ตรงกับฐานข้อมูล |
| `EADDRINUSE` | พอร์ต 3000 มีโปรแกรมอื่นใช้อยู่ เปลี่ยน `PORT` |
| `npm.ps1 cannot be loaded` (Windows) | ใช้ `npm.cmd start` หรือ `node src/server.js` แทน |

> ต้องรันจาก `src/server.js` (`npm start` ทำให้อยู่แล้ว) ส่วน `src/app.js` แค่ประกอบแอป ไม่ได้เปิดพอร์ต

---

## 5. เตรียมเครื่องมือยิง request

### 5.1 เช็กเบื้องต้นด้วยเบราว์เซอร์ (ไม่ต้องใช้ key)

เปิดในช่อง URL:

```
http://127.0.0.1:3000/health
http://127.0.0.1:3000/health/ready
```

ต้องเห็น `{"status":"ok"}` ทั้งสองอัน (`/health/ready` ตรวจการต่อฐานข้อมูลด้วย)

ส่วน `/api/v1/...` เปิดจากช่อง URL ตรง ๆ ไม่ได้ เพราะเบราว์เซอร์ใส่ header `Authorization` ให้ไม่ได้ (จะได้ 401 เสมอ และ API ตั้งใจไม่รับ key ทาง URL เพื่อไม่ให้ key ค้างใน history และ log)

### 5.2 สร้างตัวช่วยยิง request

**Windows (PowerShell)** — วางครั้งเดียวต่อหน้าต่าง
```powershell
function Call($method,$path,$key,$body){
  $p=@{Method=$method;Uri="http://127.0.0.1:3000$path";UseBasicParsing=$true;ContentType="application/json"}
  if($key){$p.Headers=@{Authorization="Bearer $key"}}
  if($body){$p.Body=$body}
  try{$r=Invoke-WebRequest @p;"$($r.StatusCode) $($r.Content)"}
  catch{"$($_.Exception.Response.StatusCode.value__) $($_.ErrorDetails.Message)"}
}
```

**Linux (Pi)** — วางครั้งเดียวต่อ session
```bash
call() {  # ใช้: call METHOD PATH [KEY] [JSON_BODY]
  curl -s -w '  -> HTTP %{http_code}\n' -X "$1" "http://127.0.0.1:3000$2" \
    ${3:+-H "Authorization: Bearer $3"} \
    ${4:+-H "Content-Type: application/json" -d "$4"}
}
```

| ส่วนของคำสั่ง | ทำอะไร |
|---|---|
| `Call` / `call` | ฟังก์ชันที่เราสร้างเอง รับ method, path, key และ body แล้วแสดง status code พร้อมเนื้อหา |
| `Invoke-WebRequest` | คำสั่งยิง HTTP ของ PowerShell (โยน error เมื่อได้ 4xx เลยต้องมี `try/catch` เพื่อจับแล้วแสดง status) |
| `curl -s` | ยิง HTTP แบบเงียบ (ไม่แสดงแถบความคืบหน้า) |
| `-w '... %{http_code}'` | ต่อท้ายผลด้วย status code |
| `-H "Authorization: Bearer ..."` | ส่ง API key ใน header |
| `-d "..."` | ส่งข้อมูล JSON ไปใน body |

> บน Windows ถ้าจะใช้ `curl` ตรง ๆ ต้องพิมพ์ `curl.exe` เพราะ `curl` ใน PowerShell เป็นชื่อเรียกอื่นของ `Invoke-WebRequest`

### 5.3 ลองเรียกโดยไม่มี key

```
Call GET /health            # Windows
call GET /health            # Linux
Call GET /api/v1/machines   # ต้องได้ 401
```

---

## 6. สร้าง API key

สร้างสอง key: อ่านอย่างเดียว และอ่าน+เขียน

**Windows**
```powershell
node scripts/create-api-key.js --name test-ro --scopes machines:read --days 7
node scripts/create-api-key.js --name test-rw --scopes "machines:read,machines:write" --days 7
```

**Linux (Pi)**
```bash
node scripts/create-api-key.js --name test-ro --scopes machines:read --days 7
node scripts/create-api-key.js --name test-rw --scopes machines:read,machines:write --days 7
```

| ตัวเลือก | ทำอะไร |
|---|---|
| `--name` | ชื่อเรียก key (ใช้ดูใน log และตาราง) |
| `--scopes` | สิทธิ์ที่ key มี คั่นด้วย comma: `machines:read` อ่าน, `machines:write` เขียน, `admin:keys` จัดการ key, `*` ทุกอย่าง |
| `--days` | จำนวนวันก่อนหมดอายุ (โหมด public **บังคับต้องใส่**) |

ผลลัพธ์จะมีบรรทัด `key:  fk_ro_...` หรือ `fk_rw_...` — **แสดงครั้งเดียวเท่านั้น** ในฐานข้อมูลเก็บแค่ hash ถ้าทำหายต้องสร้างใหม่

ตั้งตัวแปรเก็บ key ไว้ใช้ทดสอบ:

**Windows**
```powershell
$KEY_RO = "fk_ro_...ของจริง..."
$KEY_RW = "fk_rw_...ของจริง..."
$KEY_RO.Length     # ต้องได้ 70
$KEY_RW.Length     # ต้องได้ 70
```

**Linux (Pi)**
```bash
KEY_RO="fk_ro_...ของจริง..."
KEY_RW="fk_rw_...ของจริง..."
echo ${#KEY_RO}    # ต้องได้ 70
echo ${#KEY_RW}    # ต้องได้ 70
```

ความยาว 70 = คำนำหน้า `fk_ro_` (6 ตัว) + รหัส 64 ตัว ถ้าไม่ใช่ 70 แปลว่าคัดลอกไม่ครบหรือมีช่องว่างติดมา

---

## 7. ชุดทดสอบหลัก

**Windows**
```powershell
Call GET  /health/ready
Call GET  /api/v1/machines
Call GET  /api/v1/machines $KEY_RO
Call POST /api/v1/machines $KEY_RO '{"name":"Test-01","status":"running"}'
Call POST /api/v1/machines $KEY_RW '{"name":"Test-01","status":"running"}'
Call POST /api/v1/machines $KEY_RW '{"name":"","status":"xxx"}'
Call GET  /api/v1/machines/1 $KEY_RO
Call GET  /api/v1/machines/9999 $KEY_RO
Call PATCH /api/v1/machines/3 $KEY_RW '{"status":"stopped"}'
Call PATCH /api/v1/machines/3 $KEY_RW '{}'
Call PATCH /api/v1/machines/3 $KEY_RO '{"status":"stopped"}'
```

**Linux (Pi)**
```bash
call GET  /health/ready
call GET  /api/v1/machines
call GET  /api/v1/machines "$KEY_RO"
call POST /api/v1/machines "$KEY_RO" '{"name":"Test-01","status":"running"}'
call POST /api/v1/machines "$KEY_RW" '{"name":"Test-01","status":"running"}'
call POST /api/v1/machines "$KEY_RW" '{"name":"","status":"xxx"}'
call GET  /api/v1/machines/1 "$KEY_RO"
call GET  /api/v1/machines/9999 "$KEY_RO"
call PATCH /api/v1/machines/3 "$KEY_RW" '{"status":"stopped"}'
call PATCH /api/v1/machines/3 "$KEY_RW" '{}'
call PATCH /api/v1/machines/3 "$KEY_RO" '{"status":"stopped"}'
```

(เลข `3` ในคำสั่ง PATCH คือ id ของเครื่องที่สร้างจาก POST ข้างบน ให้ใช้ id ที่ได้จริง)

ผลที่ถูกต้องตามลำดับ:

| # | คำสั่ง | ผล | ความหมาย |
|---|---|---|---|
| 1 | `GET /health/ready` | 200 | ต่อฐานข้อมูลได้ |
| 2 | GET ไม่มี key | 401 | บังคับมี key |
| 3 | GET ด้วย key อ่านอย่างเดียว | 200 | อ่านข้อมูลได้ |
| 4 | POST ด้วย key อ่านอย่างเดียว | 403 | สิทธิ์ไม่พอ |
| 5 | POST ด้วย key เขียนได้ | 201 | สร้างข้อมูลได้ |
| 6 | POST ข้อมูลผิด | 400 | บอกฟิลด์ที่ผิดใน `details` |
| 7 | GET เครื่อง id ที่มี | 200 | |
| 8 | GET เครื่อง id ที่ไม่มี | 404 | |
| 9 | PATCH ด้วย key เขียนได้ | 200 | `status` เปลี่ยน, `updated_at` ขยับ |
| 10 | PATCH body ว่าง | 400 | `No fields to update` |
| 11 | PATCH ด้วย key อ่านอย่างเดียว | 403 | |

---

## 8. ทดสอบ revoke key

จำลองกรณีมือถือหาย: ยกเลิก key แล้วต้องใช้ไม่ได้ทันที

**Windows**
```powershell
mysql -u root -e "SELECT id, name, scopes, expires_at, revoked_at FROM factory.api_keys;"
node scripts/revoke-api-key.js --id 1
Call GET /api/v1/machines $KEY_RO      # ต้องได้ 401
Call GET /api/v1/machines $KEY_RW      # ต้องยังได้ 200
```

**Linux (Pi)**
```bash
sudo mysql -e "SELECT id, name, scopes, expires_at, revoked_at FROM factory.api_keys;"
node scripts/revoke-api-key.js --id 1
call GET /api/v1/machines "$KEY_RO"    # ต้องได้ 401
call GET /api/v1/machines "$KEY_RW"    # ต้องยังได้ 200
```

| ส่วนของคำสั่ง | ทำอะไร |
|---|---|
| `SELECT ... FROM api_keys` | ดูรายการ key (เห็นแค่ชื่อ, สิทธิ์, วันหมดอายุ, วันที่ถูกยกเลิก ไม่เห็นตัว key) |
| `revoke-api-key.js --id N` | ยกเลิก key ตาม id (ตั้ง `revoked_at`) |

ผลที่ถูกต้อง: key ที่ถูกยกเลิกได้ 401 ส่วน key อื่นไม่กระทบ ถ้าสั่ง revoke ซ้ำจะขึ้น `Key not found or already revoked`

---

## 9. ทดสอบ rate limit

> ทำเป็นขั้นสุดท้าย เพราะ IP ของคุณจะถูกล็อกชั่วคราว (private mode: 20 ครั้งต่อ 15 นาที)

**Windows**
```powershell
1..25 | ForEach-Object { Call GET /api/v1/machines "fk_ro_wrongwrongwrongwrongwrong" }
```

**Linux (Pi)**
```bash
for i in $(seq 25); do
  curl -s -o /dev/null -w "%{http_code}\n" \
    -H "Authorization: Bearer fk_ro_wrongwrongwrongwrongwrong" \
    http://127.0.0.1:3000/api/v1/machines
done
```

ผลที่ถูกต้อง: ได้ `401` ต่อเนื่อง แล้วเปลี่ยนเป็น `429 Too many failed attempts` เมื่อถึงเพดาน (อาจเร็วกว่า 20 ครั้ง เพราะนับรวมครั้งที่ล้มเหลวก่อนหน้านี้ในช่วง 15 นาทีเดียวกัน)

**ปลดล็อก:** ตัวนับอยู่ในหน่วยความจำ restart API ก็ล้างทันที
- Windows: กด `Ctrl+C` ที่หน้าต่าง API แล้ว `npm.cmd start` ใหม่
- Pi: `sudo systemctl restart factory-api`

---

## 10. ตรวจ audit log

**Windows**
```powershell
mysql -u root -e "SELECT event, COUNT(*) AS n FROM factory.audit_logs GROUP BY event;"
mysql -u root -e "SELECT event, ip, detail, created_at FROM factory.audit_logs ORDER BY id DESC LIMIT 15;"
```

**Linux (Pi)**
```bash
sudo mysql -e "SELECT event, COUNT(*) AS n FROM factory.audit_logs GROUP BY event;"
sudo mysql -e "SELECT event, ip, detail, created_at FROM factory.audit_logs ORDER BY id DESC LIMIT 15;"
```

| event | เกิดเมื่อ |
|---|---|
| `auth_fail` | ไม่มี key, key ผิด, key หมดอายุหรือถูก revoke (ดูเหตุผลใน `detail`) |
| `scope_denied` | key ถูกต้องแต่สิทธิ์ไม่พอ (ได้ 403) |
| `key_created` | สร้าง key |
| `key_revoked` | ยกเลิก key |

ค่าใน `detail` ของ `auth_fail`:

| detail | แปลว่า |
|---|---|
| `missing_token` | ไม่ได้ส่ง header หรือรูปแบบผิด |
| `malformed_token` | key สั้นหรือยาวผิดปกติ |
| `unknown_key` | key ไม่มีในระบบ |
| `revoked key_id=N` | key ถูกยกเลิกแล้ว |
| `expired key_id=N` | key หมดอายุ |
| `no_expiry key_id=N` | public mode ไม่รับ key ที่ไม่มีวันหมดอายุ |

> เวลาใน `created_at` ของ audit เป็นเวลาเครื่อง ส่วน `revoked_at` / `expires_at` เป็น UTC จึงต่างกันได้ ถ้าตั้งเวลาเครื่อง Pi เป็น UTC (`sudo timedatectl set-timezone UTC`) จะตรงกัน

---

## 11. ทดสอบ admin API (private mode)

ใช้ key ที่มี scope `*` หรือ `admin:keys` สร้าง/ดู/ยกเลิก key ผ่าน HTTP (โหมด public ปิดฟีเจอร์นี้ ใช้ CLI แทน)

```
node scripts/create-api-key.js --name admin --scopes "*" --days 30     # Windows (Linux ไม่ต้องมีเครื่องหมายคำพูด)
```

**Windows**
```powershell
$KEY_ADMIN = "fk_admin_...ของจริง..."
Call GET  /api/v1/admin/keys $KEY_ADMIN
Call POST /api/v1/admin/keys $KEY_ADMIN '{"name":"phone","scopes":["machines:read"],"expiresInDays":90}'
Call POST /api/v1/admin/keys/2/revoke $KEY_ADMIN
Call GET  /api/v1/admin/keys $KEY_RW       # ต้องได้ 403
```

**Linux (Pi)**
```bash
KEY_ADMIN="fk_admin_...ของจริง..."
call GET  /api/v1/admin/keys "$KEY_ADMIN"
call POST /api/v1/admin/keys "$KEY_ADMIN" '{"name":"phone","scopes":["machines:read"],"expiresInDays":90}'
call POST /api/v1/admin/keys/2/revoke "$KEY_ADMIN"
call GET  /api/v1/admin/keys "$KEY_RW"     # ต้องได้ 403
```

ผลที่ถูกต้อง: GET ได้รายการ key (ไม่มีตัว key จริง), POST ได้ 201 พร้อม key เต็ม **แสดงครั้งเดียว**, key ที่ไม่มีสิทธิ์ `admin:keys` ได้ 403

---

## 12. ทดสอบ public mode

แก้ `.env` เป็น `EXPOSURE_MODE=public` แล้ว restart API

กฎของโหมดนี้: บังคับ HTTPS, rate limit เข้มกว่า (60 ครั้ง/นาที, auth ผิด 5 ครั้ง/15 นาที), key ต้องมีวันหมดอายุ, ปิด admin API

**Windows**
```powershell
curl.exe -i http://127.0.0.1:3000/api/v1/machines                              # 400 HTTPS required
curl.exe -i -H "X-Forwarded-Proto: https" http://127.0.0.1:3000/api/v1/machines   # 401 (ผ่านด่าน HTTPS แล้ว ติดที่ไม่มี key)
node scripts/create-api-key.js --name x --scopes machines:read                 # ต้อง error: expiresInDays is required
Call GET /api/v1/admin/keys $KEY_ADMIN                                         # 404 (ไม่มี route นี้ในโหมด public)
```

**Linux (Pi)**
```bash
curl -i http://127.0.0.1:3000/api/v1/machines                                  # 400 HTTPS required
curl -i -H "X-Forwarded-Proto: https" http://127.0.0.1:3000/api/v1/machines    # 401
node scripts/create-api-key.js --name x --scopes machines:read                 # ต้อง error
```

| ส่วนของคำสั่ง | ทำอะไร |
|---|---|
| `curl -i` | แสดง header ของ response ด้วย |
| `-H "X-Forwarded-Proto: https"` | จำลองว่า proxy (Caddy / Cloudflare) ส่งมาให้ว่าผู้ใช้เข้าทาง HTTPS โปรแกรมเชื่อ header นี้เฉพาะเมื่อ request มาจากเครื่องตัวเอง (loopback) เท่านั้น |

> `/health` ยกเว้นการบังคับ HTTPS (ให้ monitoring เรียกได้)
> ถ้าทดสอบเสร็จ อย่าลืมเปลี่ยนกลับเป็น `EXPOSURE_MODE=private` ถ้ายังไม่ได้เปิดสู่อินเทอร์เน็ตจริง

---

## 13. ทดสอบเฉพาะบน Pi: firewall, Tailscale, systemd

### 13.1 systemd (รันอัตโนมัติ)

```bash
sudo systemctl status factory-api --no-pager      # ต้องเห็น active (running)
sudo journalctl -u factory-api -n 50 --no-pager   # ดู log ล่าสุด
sudo journalctl -u factory-api -f                 # ดู log สด (Ctrl+C เพื่อออก)
sudo systemctl restart factory-api                # สั่งรันใหม่
```

ทดสอบว่าถ้าโปรแกรมล้มจะลุกขึ้นใหม่เอง:

```bash
sudo kill -9 $(systemctl show -p MainPID --value factory-api)
sleep 7
sudo systemctl status factory-api --no-pager      # ต้องกลับมา active (running) เอง
```

ทดสอบเปิดเครื่องใหม่แล้วขึ้นเอง: `sudo reboot` แล้วหลังบูตเรียก `call GET /health`

| คำสั่ง | ทำอะไร |
|---|---|
| `systemctl status` | ดูสถานะ service |
| `journalctl -u factory-api` | ดู log ของ service (API เขียน log ออก stdout ซึ่ง systemd เก็บให้) |
| `kill -9 <PID>` | จำลองโปรแกรมล้ม (ตั้ง `Restart=always` ไว้ ระบบจะสั่งรันใหม่หลัง 5 วินาที) |

### 13.2 Firewall (ufw)

```bash
sudo bash deploy/ufw-private.sh      # ตั้งกฎโหมด private
sudo ufw status verbose              # ดูกฎที่ใช้อยู่
```

ผลที่ถูกต้อง: `Default: deny (incoming)` และมีกฎ allow เฉพาะ `on tailscale0` (พอร์ต 22 และ 3000)

ทดสอบจากเครื่องอื่นในวง LAN เดียวกัน (ไม่ใช่ Tailscale):

```bash
curl --max-time 5 http://<IP LAN ของ Pi>:3000/health
```

ต้อง **ต่อไม่ได้** (timeout หรือ connection refused) ซึ่งแปลว่าถูกบล็อกตามที่ตั้งใจ

### 13.3 Tailscale และการทดสอบจากมือถือ

```bash
tailscale status                     # ดูอุปกรณ์ในเครือข่าย และสถานะของ Pi
tailscale ip -4                      # IP ของ Pi ใน Tailscale (100.x.x.x)
sudo tailscale serve --bg 3000       # เปิด HTTPS ผ่าน Tailscale ไปที่ API (API ยัง listen แค่ 127.0.0.1)
tailscale serve status               # ดูว่าตั้งไว้ถูกไหม และ URL คืออะไร
```

บนมือถือ (เปิดแอป Tailscale ให้เชื่อมต่ออยู่ และ **ปิด Wi-Fi บ้านหรือใช้ 4G/5G** เพื่อทดสอบว่าเข้าจากนอกเครือข่ายได้):

1. เปิดเบราว์เซอร์ไปที่ `https://<ชื่อ-pi>.<tailnet>.ts.net/health` ต้องเห็น `{"status":"ok"}`
2. เรียก `/api/v1/machines` ด้วยแอปที่ใส่ header ได้ (เช่น HTTP Request Shortcuts บน Android, Shortcuts หรือ Hoppscotch บน iOS) โดยใส่ `Authorization: Bearer <key>`
3. ปิด Tailscale บนมือถือแล้วลองอีกครั้ง ต้อง **เข้าไม่ได้** (พิสูจน์ว่า API ไม่ได้เปิดสู่อินเทอร์เน็ต)

---

## 14. ล้างข้อมูลทดสอบ

user `factory_rw` ไม่มีสิทธิ์ DELETE ตามที่ออกแบบไว้ ต้องล้างด้วย root

**Windows**
```powershell
mysql -u root -e "DELETE FROM factory.machines WHERE name = 'Test-01';"
mysql -u root -e "SELECT id, name, revoked_at FROM factory.api_keys;"
node scripts/revoke-api-key.js --id 2      # ยกเลิก key ทดสอบทุกตัวที่ revoked_at ยังเป็น NULL
```

**Linux (Pi)**
```bash
sudo mysql -e "DELETE FROM factory.machines WHERE name = 'Test-01';"
sudo mysql -e "SELECT id, name, revoked_at FROM factory.api_keys;"
node scripts/revoke-api-key.js --id 2
```

ก่อนใช้งานจริง: ลบข้อมูลตัวอย่างทั้งหมด (`DELETE FROM factory.machines;`) ยกเลิก key ทดสอบทุกตัว และ **สุ่มรหัสผ่านฐานข้อมูลชุดใหม่** (ห้ามใช้ชุดที่เคยแสดงในแชตหรือจดไว้ที่อื่น)

---

## 15. แก้ปัญหาที่พบบ่อย

| อาการ | สาเหตุที่พบบ่อย | วิธีแก้ |
|---|---|---|
| `mysql` ไม่รู้จักคำสั่ง (Windows) | ไม่ได้อยู่ใน PATH | `$env:Path += ";C:\xampp\mysql\bin"` |
| `npm.ps1 cannot be loaded` | PowerShell บล็อกสคริปต์ | ใช้ `npm.cmd start` หรือ `node src/server.js` |
| `Cannot find module '...\server.js'` | รัน `node server.js` ผิดที่ | ต้องเป็น `node src/server.js` |
| `Access denied for user 'factory_ro'` | รหัสใน `.env` ไม่ตรงกับฐานข้อมูล | ตั้งรหัสใหม่ตามข้อ 3.2 แล้วแก้ `.env` และ restart API |
| ทุก request ที่ใส่ key ได้ 401 | ตัวแปร key ว่าง/ผิด (บน PowerShell `$RO` ชนกับ `$ro`) | ดู `detail` ใน audit log; ตรวจความยาว key = 70 |
| ได้ 429 ทั้งที่ key ถูก | ตัวนับ auth ผิดเต็มแล้ว | restart API หรือรอ 15 นาที |
| 400 `HTTPS required` | อยู่ใน public mode | ใช้ผ่าน proxy ที่ส่ง `X-Forwarded-Proto` หรือกลับไป private |
| `ER_NO_SUCH_TABLE` | ยังไม่ได้รัน `01_schema.sql` | รันตามข้อ 3.1 |
| `EADDRINUSE` | พอร์ตถูกใช้อยู่ | เปลี่ยน `PORT` หรือปิดโปรแกรมที่ใช้อยู่ |
| `/health/ready` ได้ 503 | ต่อฐานข้อมูลไม่ได้ | ตรวจว่า MySQL/MariaDB ทำงานและรหัสถูกต้อง |
| ตัวอักษรไทยเพี้ยนใน path | แค่การแสดงผลของ console | ไม่กระทบการทำงาน |

---

## 16. ตารางเทียบคำสั่ง Windows / Linux

| งาน | Windows (PowerShell) | Linux (Pi) |
|---|---|---|
| เข้าฐานข้อมูลเป็น root | `mysql -u root` | `sudo mysql` |
| รัน SQL จากไฟล์ | `mysql -u root -e "source f.sql"` | `sudo mysql < f.sql` |
| สุ่มรหัสผ่าน | `-join ((48..57)+(65..90)+(97..122) \| Get-Random -Count 24 \| ForEach-Object {[char]$_})` | `openssl rand -hex 16` |
| ตั้งตัวแปร | `$VAR = "ค่า"` | `VAR="ค่า"` |
| ดูความยาวข้อความ | `$VAR.Length` | `echo ${#VAR}` |
| คัดลอกไฟล์ | `copy a b` | `cp a b` |
| แก้ไฟล์ | `notepad .env` | `nano .env` |
| ดูไฟล์ซ่อน | `dir -Force .env*` | `ls -la .env*` |
| ดูพอร์ตที่เปิด | `netstat -ano \| findstr :3306` | `sudo ss -tlnp \| grep 3306` |
| ยิง HTTP | `curl.exe` / `Invoke-WebRequest` | `curl` |
| รัน API | `npm.cmd start` | `npm start` / `sudo systemctl start factory-api` |
| ดู log | ดูในหน้าต่างที่รัน | `sudo journalctl -u factory-api -f` |
| ปิดโปรแกรมที่รันค้าง | `Ctrl+C` | `Ctrl+C` / `sudo systemctl stop factory-api` |
| วนลูปทำซ้ำ 25 ครั้ง | `1..25 \| ForEach-Object { ... }` | `for i in $(seq 25); do ...; done` |
| Firewall | Windows Defender Firewall | `sudo ufw status verbose` |

---

## เช็กลิสต์ก่อนใช้งานจริง

- [ ] `SHOW GRANTS` ของทั้งสอง user เป็น `USAGE ON *.*` + สิทธิ์ระดับตารางเท่านั้น
- [ ] ฐานข้อมูล listen แค่ `127.0.0.1:3306`
- [ ] `.env` สิทธิ์ 600 และไม่เคยเข้า git
- [ ] รหัสผ่านฐานข้อมูลเป็นชุดใหม่ ไม่ใช่ชุดที่เคยใช้ทดสอบ
- [ ] key ทดสอบทุกตัวถูก revoke แล้ว
- [ ] ข้อมูลตัวอย่างถูกลบ
- [ ] ufw เปิดอยู่และอนุญาตเฉพาะ `tailscale0`
- [ ] ทดสอบจากมือถือนอกเครือข่ายผ่าน Tailscale ได้ และปิด Tailscale แล้วเข้าไม่ได้
- [ ] systemd ตั้ง auto-start และกลับมาเองเมื่อ process ล้ม
- [ ] ตั้ง backup ฐานข้อมูล (cron + ส่งไปเก็บที่อื่น)
