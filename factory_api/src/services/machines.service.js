const repo = require('../repositories/machines.repository');
const { AppError } = require('../utils/errors');

exports.list = (query) => repo.list(query);

exports.get = async (id) => {
  const m = await repo.findById(id);
  if (!m) throw new AppError(404, 'Machine not found');
  return m;
};

exports.create = async (data) => {
  const id = await repo.create(data);
  // อ่านผ่าน rw ไม่จำเป็น แต่ replica lag ไม่มีเพราะเครื่องเดียว
  return repo.findById(id);
};

exports.update = async (id, data) => {
  await exports.get(id); // 404 ถ้าไม่มี
  await repo.update(id, data);
  return repo.findById(id);
};

// TODO: ใส่ business logic เพิ่มเติม เช่น คำนวณ OEE, สรุปสถานะรายวัน
