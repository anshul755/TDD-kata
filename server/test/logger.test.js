const { Writable } = require('node:stream');
const { createLogger } = require('../src/platform/logger');

describe('createLogger', () => {
  it('redacts authorization headers and password fields', async () => {
    const lines = [];
    const destination = new Writable({
      write(chunk, encoding, callback) {
        lines.push(chunk.toString());
        callback();
      },
    });
    const logger = createLogger({ logLevel: 'info' }, destination);

    logger.info(
      {
        authorization: 'Bearer top-secret-token',
        password: 'plain-text-password',
        req: { headers: { authorization: 'Bearer nested-secret' } },
        body: { password: 'nested-password' },
      },
      'request received',
    );
    await new Promise((resolve) => logger.flush(resolve));

    const output = lines.join('');
    expect(output).not.toContain('top-secret-token');
    expect(output).not.toContain('plain-text-password');
    expect(output).not.toContain('nested-secret');
    expect(output).not.toContain('nested-password');
    expect(output).toContain('[Redacted]');
  });
});
