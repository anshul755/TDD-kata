const { EventEmitter } = require('node:events');
const { once } = require('node:events');
const express = require('express');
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
    expect(processRef.exit).toHaveBeenCalledWith(0);
  });

  it('drains an in-flight request before closing dependencies and exiting successfully', async () => {
    const processRef = new EventEmitter();
    processRef.exit = jest.fn();
    let signalRequestStarted;
    const requestStarted = new Promise((resolve) => {
      signalRequestStarted = resolve;
    });
    const router = express.Router();
    router.get('/slow', async (_req, res) => {
      signalRequestStarted();
      await new Promise((resolve) => setTimeout(resolve, 40));
      res.status(200).json({ status: 'finished' });
    });
    const pool = { end: jest.fn(async () => {}) };
    const redis = { close: jest.fn(async () => {}) };
    const instance = startServer({
      config: { port: 0, corsOrigins: [] },
      logger: pino({ level: 'silent' }),
      processRef,
      pool,
      redis,
      rateLimiters: {
        globalLimiter: (_req, _res, next) => next(),
        loginLimiter: (_req, _res, next) => next(),
      },
      routers: [{ path: '/api', router }],
      shutdownTimeoutMs: 15_000,
    });
    await once(instance.server, 'listening');

    const responsePromise = fetch(`http://127.0.0.1:${instance.server.address().port}/api/slow`);
    await requestStarted;
    const closed = once(instance.server, 'close');
    processRef.emit('SIGTERM');
    const response = await responsePromise;
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'finished' });
    await closed;

    expect(pool.end).toHaveBeenCalledTimes(1);
    expect(redis.close).toHaveBeenCalledTimes(1);
    expect(processRef.exit).toHaveBeenCalledWith(0);
  });
});
