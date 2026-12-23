const { z } = require('zod');

// TODO: ปรับรายการสถานะให้ตรงกับของจริง
const STATUS = ['running', 'stopped', 'maintenance', 'error'];

exports.idParam = z.object({ id: z.coerce.number().int().positive() }).strict();

exports.listQuery = z
  .object({
    limit: z.coerce.number().int().min(1).max(200).default(50),
    offset: z.coerce.number().int().min(0).default(0),
    status: z.enum(STATUS).optional()
  })
  .strict();

// TODO: เพิ่ม/ลดฟิลด์ให้ตรงกับคอลัมน์ในตาราง machines
exports.createBody = z
  .object({
    name: z.string().trim().min(1).max(100),
    location: z.string().trim().max(100).optional(),
    status: z.enum(STATUS).default('stopped')
  })
  .strict();

exports.updateBody = exports.createBody
  .partial()
  .refine((o) => Object.keys(o).length > 0, { message: 'No fields to update' });
