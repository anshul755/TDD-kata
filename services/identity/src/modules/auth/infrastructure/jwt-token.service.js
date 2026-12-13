const jwt = require('jsonwebtoken');
const { ROLES } = require('../domain/roles');
const { UnauthenticatedError } = require('../domain/errors');

class JwtTokenService {
  constructor({ secret, issuer, audience, expiresIn = '30m', clock }) {
    if (!secret || !issuer || !audience) {
      throw new Error('JWT secret, issuer, and audience are required.');
    }
    if (!clock || typeof clock.now !== 'function') {
      throw new Error('A clock with now() is required to issue and verify tokens.');
    }

    this.secret = secret;
    this.issuer = issuer;
    this.audience = audience;
    this.expiresIn = expiresIn;
    this.clock = clock;
  }

  sign(user, deadline) {
    const issuedAt = Math.floor(this.clock.now().getTime() / 1000);
    return jwt.sign(
      { role: user.role, iat: issuedAt, ...(deadline ? { exp: deadline } : {}) },
      this.secret,
      {
        algorithm: 'HS256',
        subject: user.id,
        issuer: this.issuer,
        audience: this.audience,
        ...(deadline ? {} : { expiresIn: this.expiresIn }),
      },
    );
  }

  verify(token) {
    try {
      const claims = jwt.verify(token, this.secret, {
        algorithms: ['HS256'],
        issuer: this.issuer,
        audience: this.audience,
        clockTimestamp: Math.floor(this.clock.now().getTime() / 1000),
      });

      if (
        typeof claims.sub !== 'string' ||
        typeof claims.exp !== 'number' ||
        !Object.values(ROLES).includes(claims.role)
      ) {
        throw new Error('Token claims are invalid.');
      }

      return claims;
    } catch {
      throw new UnauthenticatedError('A valid bearer token is required.');
    }
  }
}

module.exports = { JwtTokenService };
