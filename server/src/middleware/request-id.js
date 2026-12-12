const { randomUUID } = require('node:crypto');

const SAFE_REQUEST_ID = /^[A-Za-z0-9._:-]{1,128}$/;

function requestId(req, res, next) {
  const incomingId = req.get('X-Request-Id');
  const id = incomingId && SAFE_REQUEST_ID.test(incomingId) ? incomingId : randomUUID();

  req.id = id;
  res.setHeader('X-Request-Id', id);
  next();
}

module.exports = { requestId };
