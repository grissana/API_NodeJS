const service = require('../services/apiKeys.service');

exports.createKey = async (req, res) => {
  const result = await service.create({ ...req.validated.body, actorId: req.apiKey.id });
  // key เต็มแสดงครั้งเดียว
  res.status(201).json({ data: result, warning: 'Store this key now. It cannot be shown again.' });
};

exports.listKeys = async (req, res) => {
  res.json({ data: await service.list() });
};

exports.revokeKey = async (req, res) => {
  await service.revoke(req.validated.params.id, req.apiKey.id);
  res.json({ data: { revoked: true } });
};
