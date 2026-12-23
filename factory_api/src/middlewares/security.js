const helmet = require('helmet');
const cors = require('cors');
const env = require('../config/env');
const exposure = require('../config/exposure');

module.exports = function applySecurity(app) {
  app.disable('x-powered-by');
  app.set('trust proxy', exposure.trustProxy);

  app.use(
    helmet({
      hsts: exposure.hsts ? { maxAge: 15_552_000, includeSubDomains: true } : false
    })
  );

  // public mode: บังคับ HTTPS (proxy ต้องส่ง X-Forwarded-Proto) ยกเว้น /health
  if (exposure.forceHttps) {
    app.use((req, res, next) => {
      if (req.secure || req.path === '/health') return next();
      return res.status(400).json({ error: 'HTTPS required' });
    });
  }

  // CORS: เปิดเฉพาะเมื่อกำหนด origin (แอปมือถือ native ไม่ต้องใช้ CORS)
  if (env.CORS_ORIGINS.length > 0) {
    app.use(
      cors({
        origin: (origin, cb) => cb(null, !origin || env.CORS_ORIGINS.includes(origin)),
        methods: ['GET', 'POST', 'PATCH'],
        allowedHeaders: ['Authorization', 'Content-Type'],
        maxAge: 600
      })
    );
  }
};
