const env = require('./config/env');
const exposure = require('./config/exposure');
const logger = require('./utils/logger');
const db = require('./config/database');
const app = require('./app');

async function main() {
  await db.ping(); // DB ไม่พร้อม -> ไม่ start

  const hosts = [...new Set(env.HOST.split(',').map((h) => h.trim()).filter(Boolean))];

  if (hosts.some((h) => ['0.0.0.0', '::'].includes(h))) {
    logger.warn('HOST is open to all interfaces. Use 127.0.0.1 and/or a Tailscale IP (100.x.x.x), and keep ufw enabled.');
  }

  // เปิดฟังทีละที่อยู่ ถ้าตัวใดเปิดไม่ได้ (เช่น Tailscale ยังไม่พร้อม) ให้ล้มทั้งหมด
  // แล้ว systemd จะสั่งรันใหม่ให้เองหลัง 5 วินาที
  const servers = await Promise.all(
    hosts.map(
      (host) =>
        new Promise((resolve, reject) => {
          const server = app.listen(env.PORT, host);
          server.once('listening', () => {
            logger.info({ host, port: env.PORT, mode: exposure.mode }, 'factory_api started');
            resolve(server);
          });
          server.once('error', reject);
          server.on('error', (err) => logger.error({ err, host }, 'server error'));
        })
    )
  );

  const shutdown = (signal) => {
    logger.info({ signal }, 'shutting down');
    Promise.all(servers.map((s) => new Promise((r) => s.close(r)))).then(async () => {
      await db.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

process.on('unhandledRejection', (err) => logger.error({ err }, 'unhandledRejection'));
process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'uncaughtException');
  process.exit(1); // ให้ systemd restart
});

main().catch((err) => {
  logger.fatal({ err }, 'failed to start');
  process.exit(1);
});
