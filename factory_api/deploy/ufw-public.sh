#!/usr/bin/env bash
# โหมด public
#  ทางเลือก A: Cloudflare Tunnel -> ไม่ต้องเปิดพอร์ตขาเข้าเลย (แนะนำ)
#  ทางเลือก B: Caddy -> เปิด 443 (และ 80 สำหรับขอใบรับรอง)
set -euo pipefail
MODE="${1:-tunnel}"   # tunnel | caddy

sudo ufw --force reset
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow in on tailscale0 to any port 22 proto tcp     # SSH เฉพาะผ่าน Tailscale

if [ "$MODE" = "caddy" ]; then
  sudo ufw allow 443/tcp
  sudo ufw allow 80/tcp
  # TODO: ถ้ามี IP คงที่ ให้จำกัดแคบลง เช่น: sudo ufw allow from <IP> to any port 443 proto tcp
fi
# พอร์ต 3000 ของ Node ห้ามเปิด (listen แค่ 127.0.0.1)
sudo ufw --force enable
sudo ufw status verbose
