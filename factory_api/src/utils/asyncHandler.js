// Express 4 ไม่จับ error จาก async handler ให้เอง
module.exports = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
