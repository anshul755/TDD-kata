const jwt = require('jsonwebtoken');
const { JwtTokenService } = require('../infrastructure/jwt-token.service');

const secret = 'unit-test-jwt-secret-not-for-production';
const issuer = 'identity.unit.test';
const audience = 'event-ticket.unit.test';

function createClock(initial = '2026-06-01T12:00:00.000Z') {
  let current = new Date(initial);
  return {
    now: () => new Date(current),
    advance: (milliseconds) => { current = new Date(current.getTime() + milliseconds); },
  };
}

function createTokenService({ clock = createClock(), expiresIn = '30m' } = {}) {
  return {
    clock,
    service: new JwtTokenService({ secret, issuer, audience, expiresIn, clock }),
  };
}

describe('JwtTokenService', () => {
  it('signs HS256 tokens with identity, role, issuer, audience, and configured expiry', () => {
    const { service } = createTokenService();
    const token = service.sign({ id: 'user-1', role: 'customer' });
    const claims = jwt.decode(token);

    expect(claims).toMatchObject({
      sub: 'user-1',
      role: 'customer',
      iss: issuer,
      aud: audience,
      iat: expect.any(Number),
      exp: expect.any(Number),
    });
    expect(claims.exp - claims.iat).toBe(1800);
    expect(jwt.decode(token, { complete: true }).header.alg).toBe('HS256');
  });

  it('verifies a valid token', () => {
    const { service } = createTokenService();
    const token = service.sign({ id: 'user-1', role: 'admin' });

    expect(service.verify(token)).toMatchObject({ sub: 'user-1', role: 'admin' });
  });

  it('rejects an expired token using its injected clock', () => {
    const { clock, service } = createTokenService({ expiresIn: '1s' });
    const token = service.sign({ id: 'user-1', role: 'customer' });
    clock.advance(2000);

    expect(() => service.verify(token)).toThrow();
  });

  it('rejects a tampered token', () => {
    const { service } = createTokenService();
    const token = service.sign({ id: 'user-1', role: 'customer' });
    const segments = token.split('.');
    segments[2] = `${segments[2].slice(0, -1)}${segments[2].endsWith('a') ? 'b' : 'a'}`;

    expect(() => service.verify(segments.join('.'))).toThrow();
  });

  it('rejects tokens signed for another audience or issuer', () => {
    const { service } = createTokenService();
    const payload = { role: 'customer' };
    const wrongAudience = jwt.sign(payload, secret, {
      algorithm: 'HS256', subject: 'user-1', issuer, audience: 'other.audience', expiresIn: '1h',
    });
    const wrongIssuer = jwt.sign(payload, secret, {
      algorithm: 'HS256', subject: 'user-1', issuer: 'other.issuer', audience, expiresIn: '1h',
    });

    expect(() => service.verify(wrongAudience)).toThrow();
    expect(() => service.verify(wrongIssuer)).toThrow();
  });

  it('rejects alg none tokens', () => {
    const { service } = createTokenService();
    const token = jwt.sign({ role: 'customer' }, '', {
      algorithm: 'none', subject: 'user-1', issuer, audience, expiresIn: '1h',
    });

    expect(() => service.verify(token)).toThrow();
  });

  it('rejects tokens signed with another secret', () => {
    const { service } = createTokenService();
    const token = jwt.sign({ role: 'customer' }, 'another-test-secret', {
      algorithm: 'HS256', subject: 'user-1', issuer, audience, expiresIn: '1h',
    });

    expect(() => service.verify(token)).toThrow();
  });
});
