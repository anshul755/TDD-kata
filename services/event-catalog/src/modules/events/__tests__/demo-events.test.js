const {
  DEMO_EVENTS,
  assertSafeDemoSeed,
  seedDemoEvents,
} = require('../../../../scripts/demo-events');

describe('demo event catalog data', () => {
  const clock = { now: () => new Date('2026-12-13T00:00:00Z') };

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
    expect(
      DEMO_EVENTS.every((event) => Date.parse(event.startsAt) > Date.parse('2026-12-13T00:00:00Z')),
    ).toBe(true);
    expect(
      DEMO_EVENTS.every((event) => /demo listing.*sample inventory/i.test(event.description)),
    ).toBe(true);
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

    const first = await seedDemoEvents({ createEvent, clock });
    const second = await seedDemoEvents({ createEvent, clock });

    expect(first.created).toHaveLength(DEMO_EVENTS.length);
    expect(first.skipped).toHaveLength(0);
    expect(second.created).toHaveLength(0);
    expect(second.skipped).toHaveLength(DEMO_EVENTS.length);
    expect(createEvent).toHaveBeenCalledTimes(DEMO_EVENTS.length * 2);
  });

  it('rethrows non-duplicate creation failures', async () => {
    const createEvent = jest.fn().mockRejectedValue(new Error('Inventory unavailable'));

    await expect(seedDemoEvents({ createEvent, clock, events: [DEMO_EVENTS[0]] })).rejects.toThrow(
      'Inventory unavailable',
    );
  });

  it('only permits an explicitly confirmed seed against local development databases', () => {
    expect(() =>
      assertSafeDemoSeed({
        nodeEnv: 'production',
        confirmation: 'LOAD_DEMO_DATA',
        databaseUrl: 'postgres://user:pass@postgres:5432/catalog',
      }),
    ).toThrow(/production environment/i);
    expect(() =>
      assertSafeDemoSeed({
        nodeEnv: 'development',
        confirmation: '',
        databaseUrl: 'postgres://user:pass@localhost:5432/catalog',
      }),
    ).toThrow(/confirmation/i);
    expect(() =>
      assertSafeDemoSeed({
        nodeEnv: 'development',
        confirmation: 'LOAD_DEMO_DATA',
        databaseUrl: 'postgres://user:pass@database.example.com:5432/catalog',
      }),
    ).toThrow(/local database/i);
    expect(() =>
      assertSafeDemoSeed({
        nodeEnv: 'development',
        confirmation: 'LOAD_DEMO_DATA',
        databaseUrl: 'postgres://user:pass@localhost:5432/catalog',
      }),
    ).not.toThrow();
  });
});
