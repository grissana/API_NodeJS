const { ZodError } = require('zod');
const { AppError } = require('../utils/errors');
const logger = require('../utils/logger');

exports.notFound = (req, res) => res.status(404).json({ error: 'Not found' });

// eslint-disable-next-line no-unused-vars
exports.errorHandler = (err, req, res, next) => {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: 'Validation failed',
      details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }))
    });
  }
  if (err instanceof AppError) return res.status(err.status).json({ error: err.message });

  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });

  // error ของ body-parser (payload ใหญ่เกิน ฯลฯ)
  if (err.status && err.status < 500 && err.expose) {
    return res.status(err.status).json({ error: err.message });
  }

  (req.log || logger).error({ err }, 'unhandled error'); // stack อยู่ใน log เท่านั้น
  return res.status(500).json({ error: 'Internal server error' });
};
