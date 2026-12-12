const { describe, expect, it } = require('@jest/globals');
const { Event } = require('../domain/event');
const { EventCode } = require('../domain/event-code');
const { Money } = require('../domain/money');
const { Capacity } = require('../domain/capacity');

const clock = { now: () => new Date('2027-01-01T00:00:00.000Z') };

describe('Event domain', () => {
  it('normalizes event codes and enforces their shape', () => {
    expect(EventCode.create('  summer_26-x ').value).toBe('SUMMER_26-X');
    for (const value of ['ab', 'a'.repeat(31), 'A B C', 'ÉVENT']) {
      expect(() => EventCode.create(value)).toThrow();
    }
  });

  it('accepts only safe nonnegative paise amounts within the maximum', () => {
    expect(Money.create(0).value).toBe(0);
    expect(Money.create(1_000_000_000).value).toBe(1_000_000_000);
    for (const value of [-1, 1.5, Number.MAX_SAFE_INTEGER + 1, 1_000_000_001]) {
      expect(() => Money.create(value)).toThrow();
    }
  });

  it('accepts integer capacities from one through one hundred thousand', () => {
    expect(Capacity.create(1).value).toBe(1);
    expect(Capacity.create(100000).value).toBe(100000);
    for (const value of [0, -1, 1.2, 100001]) expect(() => Capacity.create(value)).toThrow();
  });

  it('creates a normalized event with initial availability matching its capacity', () => {
    const event = Event.create({
      id: '00000000-0000-4000-8000-000000000001',
      eventCode: ' summer26 ',
      name: ' Summer Sounds ',
      description: ' Outdoor music ',
      venue: ' Central Grounds ',
      category: ' Music ',
      startsAt: '2027-06-15T18:00:00Z',
      unitPriceMinor: 150000,
      capacity: 500,
    }, { clock });
    expect(event).toMatchObject({
      eventCode: 'SUMMER26',
      name: 'Summer Sounds',
      description: 'Outdoor music',
      venue: 'Central Grounds',
      category: 'Music',
      currency: 'INR',
      capacity: 500,
      availableSeats: 500,
      status: 'active',
    });
  });

  it('rejects past and malformed schedules', () => {
    const base = {
      eventCode: 'SUMMER26', name: 'Sounds', venue: 'Hall', category: 'Music',
      unitPriceMinor: 0, capacity: 1,
    };
    expect(() => Event.create({ ...base, startsAt: '2026-12-31T23:59:59Z' }, { clock })).toThrow();
    expect(() => Event.create({ ...base, startsAt: 'not-a-date' }, { clock })).toThrow();
  });

  it('rejects blank or overlong name, venue, and category values', () => {
    const base = {
      eventCode: 'SUMMER26', name: 'Sounds', venue: 'Hall', category: 'Music',
      startsAt: '2027-06-15T18:00:00Z', unitPriceMinor: 0, capacity: 1,
    };
    for (const field of ['name', 'venue', 'category']) {
      expect(() => Event.create({ ...base, [field]: '   ' }, { clock })).toThrow();
      expect(() => Event.create({ ...base, [field]: 'x'.repeat(501) }, { clock })).toThrow();
    }
  });
});
