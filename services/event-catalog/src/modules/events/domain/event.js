const { randomUUID } = require('node:crypto');
const { ValidationError } = require('../../../platform/errors');
const { Capacity } = require('./capacity');
const { EventCode } = require('./event-code');
const { Money } = require('./money');

const TEXT_LIMITS = Object.freeze({ name: 200, venue: 200, category: 100 });
const UTC_ISO_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?Z$/;

function requiredText(value, field, maxLength) {
  if (typeof value !== 'string') throw new ValidationError(`${field} must be text.`);
  const normalized = value.trim();
  if (!normalized || normalized.length > maxLength) {
    throw new ValidationError(`${field} must contain 1–${maxLength} characters.`);
  }
  return normalized;
}

function EventSchedule(startsAt, clock) {
  const parts = typeof startsAt === 'string' ? UTC_ISO_PATTERN.exec(startsAt) : null;
  if (!parts) {
    throw new ValidationError('Event start time must be a valid UTC ISO-8601 timestamp.');
  }
  const [, yearText, monthText, dayText, hourText, minuteText, secondText] = parts;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const second = Number(secondText);
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth[month - 1] || hour > 23 || minute > 59 || second > 59) {
    throw new ValidationError('Event start time must be a valid UTC ISO-8601 timestamp.');
  }
  const timestamp = Date.parse(startsAt);
  const now = clock?.now?.();
  if (!Number.isFinite(timestamp) || !(now instanceof Date) || timestamp <= now.getTime()) {
    throw new ValidationError('Event start time must be in the future.');
  }
  return startsAt;
}

class Event {
  static create(attributes, { clock, idGenerator = randomUUID } = {}) {
    if (!clock || typeof clock.now !== 'function') {
      throw new TypeError('An injected clock with now() is required to create an event.');
    }
    const event = {
      id: attributes.id || idGenerator(),
      eventCode: EventCode.create(attributes.eventCode).value,
      name: requiredText(attributes.name, 'Name', TEXT_LIMITS.name),
      description: typeof attributes.description === 'string' ? attributes.description.trim() : '',
      venue: requiredText(attributes.venue, 'Venue', TEXT_LIMITS.venue),
      category: requiredText(attributes.category, 'Category', TEXT_LIMITS.category),
      startsAt: EventSchedule(attributes.startsAt, clock),
      unitPriceMinor: Money.create(attributes.unitPriceMinor).value,
      currency: 'INR',
      capacity: Capacity.create(attributes.capacity).value,
      availableSeats: attributes.capacity,
      status: 'active',
    };
    return Object.freeze(event);
  }
}

module.exports = { Event, EventSchedule, TEXT_LIMITS };
