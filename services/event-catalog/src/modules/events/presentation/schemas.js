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

const updateEventSchema = z.object({
  eventCode: z.string().trim().min(3).max(30).regex(/^[A-Z0-9_-]+$/i).optional(),
  name: z.string().trim().min(1).max(200).optional(),
  description: z.string().optional(),
  venue: z.string().trim().min(1).max(200).optional(),
  category: z.string().trim().min(1).max(100).optional(),
  startsAt: z.iso.datetime().optional(),
  unitPriceMinor: z.number().int().safe().min(0).max(MAX_MONEY_MINOR).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, 'At least one field is required.');

module.exports = { createEventSchema, updateEventSchema };
