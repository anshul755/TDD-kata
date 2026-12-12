const { EventEmitter } = require('node:events');
const { once } = require('node:events');
const pino = require('pino');
const { startServer } = require('../src/server');

describe('startServer', () => {
  it('listens on the configured port and closes on SIGTERM', async () => {
    const processRef = new EventEmitter();
    processRef.exit = jest.fn();
    processRef.exitCode = 0;
    const logger = pino({ level: 'silent' });
    const instance = startServer({
      config: {
        port: 0,
        corsOrigins: [],
      },
      logger,
      processRef,
    });

    await once(instance.server, 'listening');
    expect(instance.server.address().port).toBeGreaterThan(0);

    const closed = once(instance.server, 'close');
    processRef.emit('SIGTERM');
    await closed;

    expect(instance.server.listening).toBe(false);
    expect(processRef.exit).not.toHaveBeenCalled();
  });
});
