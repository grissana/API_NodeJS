#!/usr/bin/env bash
# cron ตัวอย่าง (ทุกวันตี 3):  0 3 * * * /opt/factory_api/deploy/backup.sh
# TODO: ตั้ง user สำหรับ backup แยก (SELECT, LOCK TABLES, SHOW VIEW, TRIGGER) และเก็บรหัสใน ~/.my.cnf (chmod 600)
# TODO: ส่งไฟล์ไปเก็บที่อื่นด้วย (rsync ผ่าน Tailscale / rclone ไป cloud)
set -euo pipefail
DEST="${BACKUP_DIR:-/var/backups/factory}"
mkdir -p "$DEST"
mysqldump --single-transaction --routines factory | gzip > "$DEST/factory_$(date +%F).sql.gz"
find "$DEST" -name 'factory_*.sql.gz' -mtime +14 -delete
