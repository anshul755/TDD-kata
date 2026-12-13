const { DEMO_EVENTS, seedDemoEvents } = require('../../../../scripts/demo-events');
const { createEventSchema } = require('../presentation/schemas');
const { Event } = require('../domain/event');

describe('upcoming Indian shows in the demo catalog', () => {
  it('includes published Indian showtimes converted to UTC with sample inventory', () => {
    const clock = { now: () => new Date('2026-12-13T00:00:00Z') };
    const schedule = DEMO_EVENTS.map((entry) => {
      const event = Event.create(createEventSchema.parse(entry), { clock });
      expect(event.description).toMatch(/^DEMO LISTING:.*sample inventory/i);
      return [event.eventCode, event.startsAt];
    });

    expect(Object.fromEntries(schedule)).toMatchObject({
      DEMO_KETCHUP_26: '2026-12-26T12:30:00.000Z',
      DEMO_JMS_KAVYA_27: '2027-01-14T14:00:00.000Z',
      DEMO_JMS_SID_27: '2027-01-15T14:00:00.000Z',
      DEMO_JMS_SALT_27: '2027-01-16T14:00:00.000Z',
      DEMO_MAHAKAAL_27: '2027-01-17T09:30:00.000Z',
      DEMO_ART_FAIR_27: '2027-02-06T05:30:00.000Z',
      DEMO_RAAVAN_27: '2027-02-16T13:30:00.000Z',
      DEMO_DARAKHT_27: '2027-03-16T14:00:00.000Z',
    });
  });

  it('skips past and starting events so a later seed can still load future shows', async () => {
    const clock = { now: () => new Date('2027-01-01T00:00:00Z') };
    const createEvent = jest.fn();
    const events = [
      { eventCode: 'PAST', startsAt: '2026-12-31T23:59:00Z' },
      { eventCode: 'NOW', startsAt: '2027-01-01T00:00:00Z' },
      { eventCode: 'NEXT', startsAt: '2027-01-01T00:01:00Z' },
    ];

    const result = await seedDemoEvents({ clock, createEvent, events });

    expect(createEvent).toHaveBeenCalledTimes(1);
    expect(result.created).toEqual(['NEXT']);
    expect(result.skipped).toEqual(['PAST', 'NOW']);
  });
});
