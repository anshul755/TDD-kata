const { describe, expect, it } = require('@jest/globals');
const { buildEventSearchFilters } = require('../application/event-search-filters');

const now = new Date('2027-01-01T12:00:00.000Z');

describe('buildEventSearchFilters', () => {
  it('builds default pagination and stable sort options', () => {
    expect(buildEventSearchFilters({}, now)).toMatchObject({
      page: 1, pageSize: 20, sortBy: 'startsAt', order: 'asc', now: now.toISOString(),
    });
  });

  it('normalizes contains filters and escapes LIKE wildcard characters', () => {
    expect(buildEventSearchFilters({ name: ' 100%_live\\x ', venue: ' Hall% ' }, now)).toMatchObject({
      namePattern: '%100\\%\\_live\\\\x%',
      venuePattern: '%Hall\\%%',
    });
  });

  it('normalizes date-only bounds as inclusive UTC days and accepts datetime bounds', () => {
    expect(buildEventSearchFilters({ dateFrom: '2027-01-02', dateTo: '2027-01-03' }, now)).toMatchObject({
      dateFrom: '2027-01-02T00:00:00.000Z',
      dateTo: '2027-01-03',
      dateToIsDate: true,
    });
    expect(buildEventSearchFilters({ dateTo: '2027-01-03T14:30:00Z' }, now)).toMatchObject({
      dateTo: '2027-01-03T14:30:00Z',
      dateToIsDate: false,
    });
  });

  it.each([
    [{ page: '0' }],
    [{ pageSize: '101' }],
    [{ page: 'x' }],
    [{ minPriceMinor: '-1' }],
    [{ dateFrom: '2027-02-30' }],
    [{ dateFrom: '2027-02-30T12:00:00Z' }],
    [{ sortBy: 'name' }],
    [{ order: 'sideways' }],
    [{ dateFrom: '2027-01-04', dateTo: '2027-01-03' }],
    [{ minPriceMinor: '200', maxPriceMinor: '100' }],
    [{ unknown: 'value' }],
  ])('rejects invalid filters %j', (query) => {
    expect(() => buildEventSearchFilters(query, now)).toThrow(expect.objectContaining({
      code: 'VALIDATION_ERROR', httpStatus: 400,
    }));
  });
});
