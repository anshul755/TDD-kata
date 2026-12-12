const { randomUUID } = require('node:crypto');

function requestId(req, res, next) {
  const incoming = req.get('x-request-id');
  req.id = incoming || randomUUID();
  res.setHeader('X-Request-Id', req.id);
  next();
}

module.exports = { requestId };
