#!/usr/bin/env bash
# โหมด private: รับ traffic เฉพาะผ่าน Tailscale
set -euo pipefail
PORT="${1:-3000}"

sudo ufw --force reset
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow in on tailscale0 to any port 22 proto tcp     # SSH ผ่าน Tailscale เท่านั้น
sudo ufw allow in on tailscale0 to any port "$PORT" proto tcp
# ถ้าใช้ `tailscale serve` (HTTPS 443) ให้เพิ่ม:
# sudo ufw allow in on tailscale0 to any port 443 proto tcp
sudo ufw --force enable
sudo ufw status verbose
