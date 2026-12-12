const { UnauthenticatedError } = require('../modules/auth/domain/errors');

function authenticate(tokenService) {
  return (req, res, next) => {
    const authorization = req.get('authorization');
    const match = authorization?.match(/^Bearer\s+([^\s]+)$/i);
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
