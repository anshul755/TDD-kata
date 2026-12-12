const { ValidationError } = require('../../../platform/errors');

const ALLOWED_QUERY_KEYS = new Set([
  'name', 'venue', 'category', 'dateFrom', 'dateTo', 'minPriceMinor', 'maxPriceMinor',
  'sortBy', 'order', 'page', 'pageSize',
]);
const MAX_PAGE = Math.floor(Number.MAX_SAFE_INTEGER / 100) + 1;

function invalid(message) {
  throw new ValidationError(message);
}

function optionalText(value, field) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') invalid(`${field} must be a single text value.`);
  const normalized = value.trim();
  return normalized || undefined;
}

function parseInteger(value, field, { min = 0, max = Number.MAX_SAFE_INTEGER, defaultValue } = {}) {
  if (value === undefined) return defaultValue;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) invalid(`${field} must be an integer.`);
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    invalid(`${field} must be between ${min} and ${max}.`);
  }
  return parsed;
}

function isValidCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return month >= 1 && month <= 12 && day >= 1 && day <= days[month - 1];
}

function parseIsoBound(value, field) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') invalid(`${field} must be a single ISO date or datetime.`);
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    if (!isValidCalendarDate(value)) invalid(`${field} must be a valid ISO date or datetime.`);
    return { dateOnly: true, value, comparison: Date.parse(`${value}T00:00:00.000Z`) };
  }
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(Z|[+-](\d{2}):(\d{2}))$/.exec(value);
  if (!match || !isValidCalendarDate(match[1])) {
    invalid(`${field} must be a valid ISO date or datetime.`);
  }
  const hour = Number(match[2]);
  const minute = Number(match[3]);
  const second = Number(match[4]);
  const offsetHour = Number(match[6] || 0);
  const offsetMinute = Number(match[7] || 0);
  if (hour > 23 || minute > 59 || second > 59 || offsetHour > 23 || offsetMinute > 59) {
    invalid(`${field} must be a valid ISO date or datetime.`);
  }
  const comparison = Date.parse(value);
  if (!Number.isFinite(comparison)) invalid(`${field} must be a valid ISO date or datetime.`);
  return { dateOnly: false, value, comparison };
}

function escapeLike(value) {
  return value.replace(/[\\%_]/g, '\\$&');
}

function buildEventSearchFilters(query, now) {
  if (!query || typeof query !== 'object' || Array.isArray(query)) invalid('Query parameters are invalid.');
  for (const key of Object.keys(query)) {
    if (!ALLOWED_QUERY_KEYS.has(key)) invalid(`Unknown query parameter: ${key}.`);
  }
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) throw new TypeError('A valid clock date is required.');

  const dateFromParsed = parseIsoBound(query.dateFrom, 'dateFrom');
  const dateToParsed = parseIsoBound(query.dateTo, 'dateTo');
  if (dateFromParsed && dateToParsed) {
    const afterRange = dateToParsed.dateOnly
      ? dateFromParsed.comparison >= dateToParsed.comparison + 24 * 60 * 60 * 1000
      : dateFromParsed.comparison > dateToParsed.comparison;
    if (afterRange) invalid('dateFrom must be earlier than or equal to dateTo.');
  }

  const minPriceMinor = parseInteger(query.minPriceMinor, 'minPriceMinor');
  const maxPriceMinor = parseInteger(query.maxPriceMinor, 'maxPriceMinor');
  if (minPriceMinor !== undefined && maxPriceMinor !== undefined && minPriceMinor > maxPriceMinor) {
    invalid('minPriceMinor must be less than or equal to maxPriceMinor.');
  }

  const name = optionalText(query.name, 'name');
  const venue = optionalText(query.venue, 'venue');
  const category = optionalText(query.category, 'category');
  const sortBy = query.sortBy === undefined ? 'startsAt' : query.sortBy;
  const order = query.order === undefined ? 'asc' : query.order;
  if (!['startsAt', 'price'].includes(sortBy)) invalid('sortBy must be startsAt or price.');
  if (!['asc', 'desc'].includes(order)) invalid('order must be asc or desc.');

  return Object.freeze({
    now: now.toISOString(),
    namePattern: name ? `%${escapeLike(name)}%` : undefined,
    venuePattern: venue ? `%${escapeLike(venue)}%` : undefined,
    category,
    dateFrom: dateFromParsed
      ? dateFromParsed.dateOnly ? `${dateFromParsed.value}T00:00:00.000Z` : dateFromParsed.value
      : undefined,
    dateTo: dateToParsed?.value,
    dateToIsDate: dateToParsed?.dateOnly || false,
    minPriceMinor,
    maxPriceMinor,
    sortBy,
    order,
    page: parseInteger(query.page, 'page', { min: 1, max: MAX_PAGE, defaultValue: 1 }),
    pageSize: parseInteger(query.pageSize, 'pageSize', { min: 1, max: 100, defaultValue: 20 }),
  });
}

module.exports = { buildEventSearchFilters };
