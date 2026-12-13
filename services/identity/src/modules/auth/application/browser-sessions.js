const { createHash, randomBytes } = require('node:crypto');
const { UnauthenticatedError } = require('../domain/errors');

function digest(id) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(id)) throw new UnauthenticatedError();
  return createHash('sha256').update(id).digest();
}

class BrowserSessions {
  constructor({ sessions, tokenService, clock }) {
    Object.assign(this, { sessions, tokenService, clock });
  }

  async start({ user, accessToken }, previousId) {
    const { exp, iat } = this.tokenService.verify(accessToken);
    const id = randomBytes(32).toString('base64url');
    await this.sessions.start({
      user,
      digest: digest(id),
      previous: previousId ? digest(previousId) : null,
      expiresAt: new Date(exp * 1000),
      now: this.clock.now(),
    });
    return { id, ttl: exp - iat };
  }

  async restore(id) {
    const session = await this.sessions.findActive(digest(id), this.clock.now());
    if (!session) throw new UnauthenticatedError();
    const { user, expiresAt } = session;
    const deadline = Math.floor(expiresAt.getTime() / 1000);
    const remaining = deadline - Math.floor(this.clock.now().getTime() / 1000);
    if (remaining <= 0) throw new UnauthenticatedError();
    return {
      user,
      accessToken: this.tokenService.sign(user, deadline),
      tokenType: 'Bearer',
      expiresIn: remaining + 's',
    };
  }

  logout(id) {
    return this.sessions.revoke(digest(id));
  }
}

module.exports = { BrowserSessions };
