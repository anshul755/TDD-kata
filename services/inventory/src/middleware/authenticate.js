const { AppError } = require('../platform/errors');

function authenticate(tokenService) {
  return (req, res, next) => {
    const match = /^Bearer\s+(.+)$/i.exec(req.get('authorization') || '');
    if (!match) return next(new AppError('UNAUTHENTICATED', 'A valid bearer token is required.', 401));
    try {
      const claims = tokenService.verify(match[1]);
      if (!claims.sub || !claims.role) throw new Error('Required claims are missing.');
      req.auth = { userId: claims.sub, role: claims.role };
      return next();
    } catch {
      return next(new AppError('UNAUTHENTICATED', 'A valid bearer token is required.', 401));
    }
  };
}

module.exports = { authenticate };
