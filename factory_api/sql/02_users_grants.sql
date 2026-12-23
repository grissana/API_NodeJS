-- รันหลัง 01_schema.sql: sudo mysql < sql/02_users_grants.sql
-- เปลี่ยนรหัสผ่านก่อนรัน (สร้างด้วย: openssl rand -base64 32)

CREATE USER IF NOT EXISTS 'factory_ro'@'localhost' IDENTIFIED BY 'CHANGE_ME_RO_PASSWORD';
CREATE USER IF NOT EXISTS 'factory_rw'@'localhost' IDENTIFIED BY 'CHANGE_ME_RW_PASSWORD';

-- อ่านอย่างเดียว: เฉพาะตารางข้อมูลเครื่องจักร (ไม่เห็น api_keys)
GRANT SELECT ON factory.machines TO 'factory_ro'@'localhost';
-- TODO: เพิ่มตารางข้อมูลอื่นที่ API ต้องอ่าน เช่น GRANT SELECT ON factory.sensor_readings TO 'factory_ro'@'localhost';

-- เขียน: ไม่มี DELETE / DROP / ALTER
GRANT SELECT, INSERT, UPDATE ON factory.machines TO 'factory_rw'@'localhost';
GRANT SELECT, INSERT, UPDATE ON factory.api_keys TO 'factory_rw'@'localhost';
GRANT INSERT ON factory.audit_logs TO 'factory_rw'@'localhost';

FLUSH PRIVILEGES;

-- ตรวจสอบ bind-address: ใน /etc/mysql/mariadb.conf.d/50-server.cnf (หรือ mysql.conf.d/mysqld.cnf)
--   bind-address = 127.0.0.1
