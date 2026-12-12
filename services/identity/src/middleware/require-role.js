const { ForbiddenError, UnauthenticatedError } = require('../modules/auth/domain/errors');

function requireRole(role) {
  return (req, res, next) => {
    if (!req.auth) return next(new UnauthenticatedError());
    if (req.auth.role !== role) return next(new ForbiddenError());
    return next();
  };
}

module.exports = { requireRole };
