const { UnauthenticatedError } = require('../platform/errors');

function authenticate(tokenService) {
  return (req, res, next) => {
    const match = req.get('authorization')?.match(/^Bearer\s+([^\s]+)$/i);
    if (!match) return next(new UnauthenticatedError());
    try {
      const claims = tokenService.verify(match[1]);
      req.auth = { userId: claims.sub, role: claims.role };
      return next();
    } catch {
      return next(new UnauthenticatedError());
    }
  };
}

module.exports = { authenticate };
