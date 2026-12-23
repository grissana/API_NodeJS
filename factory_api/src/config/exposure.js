// โปรไฟล์ความเข้มงวด สลับด้วย EXPOSURE_MODE=private|public
const env = require('./env');

const profiles = {
  private: {
    rateLimit: { windowMs: 60_000, limit: 300 },
    authFailLimit: { windowMs: 15 * 60_000, limit: 20 },
    requireKeyExpiry: false, // key ไม่ต้องมีวันหมดอายุ
    hsts: false,             // HTTPS ทำที่ tailscale serve
    forceHttps: false,
    adminRoutes: true,       // เปิด /api/v1/admin/keys
    // เชื่อ X-Forwarded-For เฉพาะเมื่อ request มาจาก loopback (tailscale serve / Caddy / cloudflared)
    trustProxy: 'loopback'
  },
  public: {
    rateLimit: { windowMs: 60_000, limit: 60 },
    authFailLimit: { windowMs: 15 * 60_000, limit: 5 },
    requireKeyExpiry: true,  // key ต้องมี expires_at
    hsts: true,
    forceHttps: true,        // ปฏิเสธ request ที่ไม่ใช่ HTTPS (ดูจาก X-Forwarded-Proto)
    adminRoutes: false,      // ปิด admin API ผ่านเน็ต ใช้ CLI (scripts/) แทน
    trustProxy: 'loopback'
  }
};

module.exports = Object.freeze({ mode: env.EXPOSURE_MODE, ...profiles[env.EXPOSURE_MODE] });
