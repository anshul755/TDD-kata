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

module.exports = { eventEnvelopeSchema };
