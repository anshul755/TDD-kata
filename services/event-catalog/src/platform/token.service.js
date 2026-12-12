const jwt = require('jsonwebtoken');

class TokenService {
  constructor({ secret, issuer, audience }) {
    this.secret = secret;
    this.issuer = issuer;
    this.audience = audience;
  }

  verify(token) {
    return jwt.verify(token, this.secret, {
      algorithms: ['HS256'],
      issuer: this.issuer,
      audience: this.audience,
    });
  }
}

module.exports = { TokenService };
