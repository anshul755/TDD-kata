const { describe, expect, it } = require('@jest/globals');
const { buildEvent, eventEnvelopeSchema } = require('../domain/event-envelope');

describe('event envelope', () => {
  it('builds a valid UTC envelope using the injected clock', () => {
    const envelope = buildEvent('EventCreated', 'event-1', { name: 'Summer Sounds' }, {
      correlationId: 'request-1',
      clock: { now: () => new Date('2027-01-02T03:04:05.000Z') },
    });
    expect(eventEnvelopeSchema.parse(envelope)).toMatchObject({
      eventType: 'EventCreated',
      aggregateId: 'event-1',
      correlationId: 'request-1',
      occurredAt: '2027-01-02T03:04:05.000Z',
    });
  });

  it('rejects malformed envelopes', () => {
    expect(() => eventEnvelopeSchema.parse({ eventId: 'bad', eventType: '', version: 0 })).toThrow();
  });
});
