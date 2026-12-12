const { z } = require('zod');
const { MAX_MONEY_MINOR } = require('../domain/money');

const createEventSchema = z.object({
  eventCode: z.string().trim().min(1).max(100),
  name: z.string().trim().min(1).max(200),
  description: z.string().optional(),
  venue: z.string().trim().min(1).max(200),
  category: z.string().trim().min(1).max(100),
  startsAt: z.iso.datetime(),
  unitPriceMinor: z.number().int().safe().min(0).max(MAX_MONEY_MINOR),
  capacity: z.number().int().min(1).max(100000),
}).strict();

module.exports = { createEventSchema };
