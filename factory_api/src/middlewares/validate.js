// ใช้: validate({ params: zodSchema, query: zodSchema, body: zodSchema })
// ผลลัพธ์อยู่ที่ req.validated.{params,query,body}
module.exports = (schemas) => (req, res, next) => {
  try {
    req.validated = {};
    for (const part of ['params', 'query', 'body']) {
      if (schemas[part]) req.validated[part] = schemas[part].parse(req[part]);
    }
    next();
  } catch (err) {
    next(err); // ZodError -> errorHandler ตอบ 400
  }
};
