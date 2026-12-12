const { systemClock } = require('../src/platform/clock');
const { MutableClock } = require('./helpers/clock');

describe('systemClock', () => {
  it('returns the current time as a Date', () => {
    expect(systemClock.now()).toBeInstanceOf(Date);
  });
});

describe('MutableClock', () => {
  it('supports setting and advancing time without exposing its internal Date', () => {
    const clock = new MutableClock('2026-01-01T00:00:00.000Z');
    const firstRead = clock.now();
    firstRead.setUTCFullYear(2000);

    expect(clock.now().toISOString()).toBe('2026-01-01T00:00:00.000Z');

    clock.advance(90_000);
    expect(clock.now().toISOString()).toBe('2026-01-01T00:01:30.000Z');

    clock.set('2026-02-01T12:00:00.000Z');
    expect(clock.now().toISOString()).toBe('2026-02-01T12:00:00.000Z');
  });
});
