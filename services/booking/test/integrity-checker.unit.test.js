const { describe, expect, it } = require('@jest/globals');
const { checkIntegrity } = require('../src/platform/integrity-checker');

describe('Booking integrity checker', () => {
  it('reports corrupted booking totals and stale unpublished outbox events', async () => {
    const pool = {
      query: jest.fn(async () => ({
        rows: [
          { kind: 'booking_total_mismatch', recordId: 'booking-1' },
          { kind: 'outbox_too_old', recordId: 'outbox-1' },
        ],
      })),
    };

    const report = await checkIntegrity(pool, {
      now: new Date('2027-01-01T00:00:00.000Z'),
      outboxMaxAgeMinutes: 20,
    });

    expect(report.exitCode).toBe(1);
    expect(report.violations.map(({ kind }) => kind)).toEqual([
      'booking_total_mismatch',
      'outbox_too_old',
    ]);
    expect(pool.query.mock.calls[0][1]).toEqual(['2027-01-01T00:00:00.000Z', 20]);
  });

  it('passes when booking totals and outbox age are clean', async () => {
    const pool = { query: jest.fn(async () => ({ rows: [] })) };
    const report = await checkIntegrity(pool, {
      now: new Date('2027-01-01T00:00:00.000Z'),
      outboxMaxAgeMinutes: 15,
    });
    expect(report).toEqual({ violations: [], exitCode: 0 });
  });
});
