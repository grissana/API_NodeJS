const service = require('../services/machines.service');

exports.list = async (req, res) => {
  const { limit, offset } = req.validated.query;
  const data = await service.list(req.validated.query);
  res.json({ data, limit, offset });
};

exports.get = async (req, res) => {
  res.json({ data: await service.get(req.validated.params.id) });
};

exports.create = async (req, res) => {
  res.status(201).json({ data: await service.create(req.validated.body) });
};

exports.update = async (req, res) => {
  res.json({ data: await service.update(req.validated.params.id, req.validated.body) });
};
