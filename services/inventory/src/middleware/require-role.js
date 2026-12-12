const { AppError } = require('../platform/errors');

function requireRole(role) {
  return (req, res, next) => req.auth?.role === role
    ? next()
    : next(new AppError('FORBIDDEN', 'Administrator access is required.', 403));
}

module.exports = { requireRole };
