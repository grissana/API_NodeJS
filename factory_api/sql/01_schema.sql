-- รันด้วย: sudo mysql < sql/01_schema.sql
CREATE DATABASE IF NOT EXISTS factory CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE factory;

CREATE TABLE IF NOT EXISTS api_keys (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name         VARCHAR(100) NOT NULL,
  key_prefix   VARCHAR(20)  NOT NULL,          -- 14 ตัวแรกของ key ไว้ดูว่าเป็นตัวไหน
  key_hash     CHAR(64)     NOT NULL,          -- SHA-256 (ไม่เก็บ key จริง)
  scopes       VARCHAR(255) NOT NULL,          -- คั่นด้วย comma
  expires_at   DATETIME NULL,                  -- UTC
  revoked_at   DATETIME NULL,
  last_used_at DATETIME NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_key_hash (key_hash)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS audit_logs (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  event      VARCHAR(50)  NOT NULL,            -- auth_fail, scope_denied, key_created, key_revoked
  api_key_id INT UNSIGNED NULL,
  ip         VARCHAR(45)  NULL,
  detail     VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_event_time (event, created_at)
) ENGINE=InnoDB;

-- TODO: ถ้ามีตาราง machines อยู่แล้ว ให้ข้ามส่วนนี้ และแก้ repository/validator ให้ตรงกับของจริง
CREATE TABLE IF NOT EXISTS machines (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name       VARCHAR(100) NOT NULL,
  location   VARCHAR(100) NULL,
  status     ENUM('running','stopped','maintenance','error') NOT NULL DEFAULT 'stopped',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- แนะนำ: ตั้ง timezone ของเครื่อง Pi เป็น UTC หรือ MySQL default_time_zone='+00:00' เพื่อไม่ให้เวลาเพี้ยน
