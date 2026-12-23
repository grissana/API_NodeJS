const express = require('express');
const applySecurity = require('./middlewares/security');
const requestLogger = require('./middlewares/requestLogger');
const ipAllowlist = require('./middlewares/ipAllowlist');
const { globalLimiter } = require('./middlewares/rateLimit');
const { notFound, errorHandler } = require('./middlewares/errorHandler');

const app = express();

applySecurity(app);
app.use(requestLogger);
app.use(ipAllowlist);
app.use(globalLimiter);
app.use(express.json({ limit: '10kb' }));

app.use(require('./routes'));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
