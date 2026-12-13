const { DEMO_EVENTS, seedDemoEvents } = require('../../../../scripts/demo-events');

describe('demo event catalog data', () => {
  it('covers popular event categories with future, explicitly sample-only inventory', () => {
    const categories = new Set(DEMO_EVENTS.map((event) => event.category));
    const codes = DEMO_EVENTS.map((event) => event.eventCode);

    expect(categories).toEqual(
      new Set([
        'Music',
        'Comedy',
        'Cinema',
        'Theatre',
        'Nightlife',
        'Sports',
        'Festivals',
        'Food & Drink',
        'Workshops',
        'Exhibitions',
        'Social',
        'Experiences',
      ]),
    );
    expect(new Set(codes).size).toBe(codes.length);
    expect(DEMO_EVENTS.every((event) => Date.parse(event.startsAt) > Date.parse('2026-12-13T00:00:00Z'))).toBe(true);
    expect(DEMO_EVENTS.every((event) => /demo listing.*sample inventory/i.test(event.description))).toBe(true);
  });

  it('skips existing event codes and does not fail when seeding twice', async () => {
    const createdCodes = new Set();
    const createEvent = jest.fn(async (event) => {
      if (createdCodes.has(event.eventCode)) {
        const error = new Error('Event code already exists');
        error.code = 'EVENT_CODE_TAKEN';
        throw error;
      }
      createdCodes.add(event.eventCode);
      return { id: event.eventCode };
    });

    const first = await seedDemoEvents({ createEvent });
    const second = await seedDemoEvents({ createEvent });

    expect(first.created).toHaveLength(DEMO_EVENTS.length);
    expect(first.skipped).toHaveLength(0);
    expect(second.created).toHaveLength(0);
    expect(second.skipped).toHaveLength(DEMO_EVENTS.length);
    expect(createEvent).toHaveBeenCalledTimes(DEMO_EVENTS.length * 2);
  });

  it('rethrows non-duplicate creation failures', async () => {
    const createEvent = jest.fn().mockRejectedValue(new Error('Inventory unavailable'));

    await expect(seedDemoEvents({ createEvent, events: [DEMO_EVENTS[0]] })).rejects.toThrow(
      'Inventory unavailable',
    );
  });
});
