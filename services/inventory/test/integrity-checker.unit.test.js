const { describe, expect, it } = require('@jest/globals');
const { checkIntegrity } = require('../src/platform/integrity-checker');

describe('Inventory integrity checker', () => {
  it('reports seat mismatches, invalid seat bounds, and stale unpublished outbox events', async () => {
    const pool = {
      query: jest.fn(async () => ({
        rows: [
          { kind: 'inventory_seat_mismatch', recordId: 'event-1' },
          { kind: 'inventory_seats_out_of_bounds', recordId: 'event-2' },
          { kind: 'outbox_too_old', recordId: 'outbox-1' },
        ],
      })),
    };

    const report = await checkIntegrity(pool, {
      now: new Date('2027-01-01T00:00:00.000Z'),
      outboxMaxAgeMinutes: 5,
    });

    expect(report.exitCode).toBe(1);
    expect(report.violations.map(({ kind }) => kind)).toEqual([
      'inventory_seat_mismatch',
      'inventory_seats_out_of_bounds',
      'outbox_too_old',
    ]);
    expect(pool.query.mock.calls[0][1]).toEqual(['2027-01-01T00:00:00.000Z', 5]);
  });

  it('passes when inventory reservation totals and outbox age are clean', async () => {
    const pool = { query: jest.fn(async () => ({ rows: [] })) };
    const report = await checkIntegrity(pool, {
      now: new Date('2027-01-01T00:00:00.000Z'),
      outboxMaxAgeMinutes: 15,
    });
    expect(report).toEqual({ violations: [], exitCode: 0 });
  });
});
