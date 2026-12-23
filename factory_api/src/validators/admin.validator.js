const { z } = require('zod');

exports.createKeyBody = z
  .object({
    name: z.string().trim().min(1).max(100),
    scopes: z.array(z.string().min(1).max(50)).min(1).max(10),
    expiresInDays: z.number().int().min(1).max(365).optional()
  })
  .strict();

exports.idParam = z.object({ id: z.coerce.number().int().positive() }).strict();
