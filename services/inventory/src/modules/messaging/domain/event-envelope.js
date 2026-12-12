const { randomUUID } = require('node:crypto');
const { z } = require('zod');

const eventEnvelopeSchema = z.object({
  eventId: z.string().uuid(),
  eventType: z.string().min(1),
  version: z.number().int().positive(),
  occurredAt: z.iso.datetime(),
  aggregateId: z.string().min(1),
  correlationId: z.string().min(1).nullable(),
  payload: z.record(z.string(), z.unknown()),
}).strict();

function buildEvent(type, aggregateId, payload, { correlationId = null, clock } = {}) {
  if (!clock || typeof clock.now !== 'function') {
    throw new TypeError('An injected clock with now() is required to build an event.');
  }
  return eventEnvelopeSchema.parse({
    eventId: randomUUID(),
    eventType: type,
    version: 1,
    occurredAt: clock.now().toISOString(),
    aggregateId,
    correlationId,
    payload,
  });
}

module.exports = { buildEvent, eventEnvelopeSchema };
