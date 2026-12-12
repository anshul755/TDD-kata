const { createHmac, timingSafeEqual } = require('node:crypto');
const { UnauthenticatedError } = require('../modules/bookings/domain/errors');

function decodePart(part) {
  return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
}

class TokenService {
  constructor({ secret, issuer, audience, clock = { now: () => new Date() } }) {
    Object.assign(this, { secret, issuer, audience, clock });
  }

  verify(token) {
    try {
      const [headerPart, payloadPart, signaturePart, ...rest] = token.split('.');
      if (!headerPart || !payloadPart || !signaturePart || rest.length) throw new Error('Malformed token.');
      const header = decodePart(headerPart);
      const claims = decodePart(payloadPart);
      if (header.alg !== 'HS256') throw new Error('Unsupported signing algorithm.');
      const signingInput = `${headerPart}.${payloadPart}`;
      const expected = createHmac('sha256', this.secret).update(signingInput).digest();
      const received = Buffer.from(signaturePart, 'base64url');
      if (expected.length !== received.length || !timingSafeEqual(expected, received)) throw new Error('Invalid signature.');
      const nowSeconds = Math.floor(this.clock.now().getTime() / 1000);
      if (claims.iss !== this.issuer || !(claims.aud === this.audience || claims.aud?.includes?.(this.audience))) {
        throw new Error('Issuer or audience is invalid.');
      }
      if (typeof claims.sub !== 'string' || typeof claims.exp !== 'number' || claims.exp <= nowSeconds) {
        throw new Error('Token claims are expired or invalid.');
      }
      return claims;
    } catch {
      throw new UnauthenticatedError();
    }
  }
}

module.exports = { TokenService };
