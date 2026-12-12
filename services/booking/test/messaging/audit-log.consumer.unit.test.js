const { describe, expect, it } = require('@jest/globals');
const {
  createAuditLogHandler,
} = require('../../src/modules/messaging/consumers/audit-log.consumer');

describe('audit log consumer handler', () => {
  it('writes an envelope once using the consumer transaction client', async () => {
    const client = { query: jest.fn(async () => ({ rowCount: 1 })) };
    const handler = createAuditLogHandler();
    const envelope = {
      eventId: 'e0000000-0000-4000-8000-000000000001',
      eventType: 'BookingConfirmed',
      version: 1,
      occurredAt: '2035-01-01T00:00:00.000Z',
      aggregateId: 'booking-1',
      correlationId: 'request-1',
      payload: { eventId: 'event-1' },
    };

    await handler(envelope, { client });

    expect(client.query).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO audit_log'), [
      envelope.eventId,
      envelope.eventType,
      envelope.aggregateId,
      JSON.stringify(envelope.payload),
      envelope.occurredAt,
    ]);
    expect(client.query.mock.calls[0][0]).toMatch(/ON CONFLICT \(event_id\) DO NOTHING/);
  });
});
