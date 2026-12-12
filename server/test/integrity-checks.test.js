const { describe, expect, it } = require('@jest/globals');
const { runIntegrityChecks } = require('../scripts/check-integrity');

describe('repository integrity check orchestrator', () => {
  it('runs each service-owned check and returns exit code 1 if any service reports violations', () => {
    const runCommand = jest.fn((service) => ({
      status: service === 'inventory' ? 1 : 0,
      stdout: `${service}: checked`,
      stderr: '',
    }));

    const result = runIntegrityChecks({ runCommand, outboxMaxAgeMinutes: 30 });

    expect(runCommand.mock.calls.map(([service]) => service)).toEqual([
      'identity',
      'event-catalog',
      'inventory',
      'booking',
    ]);
    expect(runCommand.mock.calls[0][1]).toBe(30);
    expect(result.exitCode).toBe(1);
    expect(result.output).toContain('inventory: checked');
  });
});
