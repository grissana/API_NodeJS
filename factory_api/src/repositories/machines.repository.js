const { ro, rw } = require('../config/database');

// TODO: แก้รายการคอลัมน์ให้ตรงกับตารางจริง
const COLUMNS = 'id, name, location, status, created_at, updated_at';
// คอลัมน์ที่อนุญาตให้ UPDATE (whitelist ในโค้ด ไม่รับชื่อคอลัมน์จาก client)
const UPDATABLE = ['name', 'location', 'status'];

exports.list = async ({ limit, offset, status }) => {
  // limit/offset ผ่าน zod เป็นจำนวนเต็มแล้ว: ใส่ตรงๆ เพื่อเลี่ยงบั๊ก LIMIT ? ของ prepared statement
  const lim = Number(limit);
  const off = Number(offset);
  if (!Number.isInteger(lim) || !Number.isInteger(off)) throw new Error('invalid paging');

  let sql = `SELECT ${COLUMNS} FROM machines`;
  const params = [];
  if (status) {
    sql += ' WHERE status = ?';
    params.push(status);
  }
  sql += ` ORDER BY id DESC LIMIT ${lim} OFFSET ${off}`;
  const [rows] = await ro.execute(sql, params);
  return rows;
};

exports.findById = async (id) => {
  const [rows] = await ro.execute(`SELECT ${COLUMNS} FROM machines WHERE id = ? LIMIT 1`, [id]);
  return rows[0] || null;
};

exports.create = async ({ name, location, status }) => {
  const [r] = await rw.execute(
    'INSERT INTO machines (name, location, status) VALUES (?, ?, ?)',
    [name, location ?? null, status]
  );
  return r.insertId;
};

exports.update = async (id, data) => {
  const cols = UPDATABLE.filter((c) => data[c] !== undefined);
  if (cols.length === 0) return;
  const sql = `UPDATE machines SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`;
  await rw.execute(sql, [...cols.map((c) => data[c]), id]);
};

// ไม่มี delete โดยตั้งใจ (user factory_rw ไม่มีสิทธิ์ DELETE)
// TODO: ถ้าต้องการ ให้ใช้ soft delete (เพิ่มคอลัมน์ deleted_at)
