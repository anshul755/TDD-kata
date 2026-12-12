const { NotFoundError } = require('../platform/errors');

function notFound(req, res, next) {
  next(new NotFoundError());
}

module.exports = { notFound };
