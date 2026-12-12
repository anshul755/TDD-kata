const http = require('node:http');
const { describe, expect, it } = require('@jest/globals');
const { createWorker } = require('../../src/worker');
const { loadWorkerConfig } = require('../../src/platform/config');

function request(port, path) {
  return new Promise((resolve, reject) => {
    http
      .get({ host: '127.0.0.1', port, path }, (response) => {
        let body = '';
        response.setEncoding('utf8');
        response.on('data', (chunk) => {
          body += chunk;
        });
        response.on('end', () => resolve({ status: response.statusCode, body: JSON.parse(body) }));
      })
      .on('error', reject);
  });
}

function createHarness(overrides = {}) {
  const calls = [];
  let intervalHandler;
  const pool = {
    query: jest.fn(async () => ({ rows: [{ '?column?': 1 }] })),
    end: jest.fn(async () => calls.push('pool.end')),
  };
  const logger = { info: jest.fn(), error: jest.fn(), warn: jest.fn() };
  const relay = { stop: jest.fn(async () => calls.push('relay.stop')) };
  const consumer = {
    start: jest.fn(async () => calls.push('consumer.start')),
    stop: jest.fn(async () => calls.push('consumer.stop')),
  };
  const producer = { disconnect: jest.fn(async () => calls.push('producer.disconnect')) };
  const worker = createWorker({
    config: { workerHealthPort: 0, kafkaBrokers: 'localhost:9092' },
    pool,
    logger,
    producer,
    startRelay: jest.fn(() => relay),
    createAuditConsumer: jest.fn(() => consumer),
    getBacklogStats: jest.fn(async () => ({
      backlogSize: 3,
      oldestUnpublishedAt: new Date('2035-01-01T00:00:00.000Z'),
    })),
    clock: { now: () => new Date('2035-01-01T00:00:05.000Z') },
    setIntervalFn: (callback, intervalMs) => {
      intervalHandler = callback;
      return { intervalMs };
    },
    clearIntervalFn: jest.fn(),
    ...overrides,
  });
  return {
    worker,
    pool,
    logger,
    relay,
    consumer,
    producer,
    calls,
    get intervalHandler() {
      return intervalHandler;
    },
  };
}

describe('Booking worker process', () => {
  it('requires Kafka brokers and defaults the health endpoint port', () => {
    expect(() =>
      loadWorkerConfig({ BOOKING_DATABASE_URL: 'postgres://localhost/booking' }),
    ).toThrow(/KAFKA_BROKERS/);
    expect(
      loadWorkerConfig({
        BOOKING_DATABASE_URL: 'postgres://localhost/booking',
        KAFKA_BROKERS: 'localhost:9092',
      }),
    ).toMatchObject({ kafkaBrokers: 'localhost:9092', workerHealthPort: 4001 });
  });

  it('exposes liveness and database readiness checks', async () => {
    const h = createHarness();
    await h.worker.start();
    const port = h.worker.address().port;

    expect(await request(port, '/health/live')).toEqual({ status: 200, body: { status: 'ok' } });
    expect(await request(port, '/health/ready')).toEqual({
      status: 200,
      body: { status: 'ok', checks: { postgres: 'ok' } },
    });
    await h.worker.stop();
  });

  it('reports readiness unavailable when its database check fails', async () => {
    const h = createHarness({
      pool: {
        query: jest.fn(async () => {
          throw new Error('db down');
        }),
        end: jest.fn(),
      },
    });
    await h.worker.start();

    expect(await request(h.worker.address().port, '/health/ready')).toEqual({
      status: 503,
      body: { status: 'unavailable', checks: { postgres: 'unavailable' } },
    });
    await h.worker.stop();
  });

  it('logs backlog size and oldest-event age every 30 seconds', async () => {
    const h = createHarness();
    await h.worker.start();
    expect(h.intervalHandler).toBeDefined();
    expect(h.worker.intervalMs).toBe(30000);
    await h.intervalHandler();

    expect(h.logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ backlogSize: 3, oldestAgeMs: 5000 }),
      'Booking outbox backlog',
    );
    await h.worker.stop();
  });

  it('stops relay and consumer before disconnecting Kafka and closing the pool', async () => {
    const h = createHarness();
    await h.worker.start();
    await h.worker.stop();

    expect(h.calls).toEqual([
      'consumer.start',
      'relay.stop',
      'consumer.stop',
      'producer.disconnect',
      'pool.end',
    ]);
    expect(h.worker.server.listening).toBe(false);
  });
});
