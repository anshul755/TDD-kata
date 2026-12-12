const { AppError } = require('../../../platform/errors');
const { buildEventSearchFilters } = require('./event-search-filters');
const { createHash } = require('node:crypto');

const CACHE_TTL_SECONDS = 45;
const CACHE_FILTER_FIELDS = Object.freeze([
  'namePattern',
  'venuePattern',
  'category',
  'dateFrom',
  'dateTo',
  'dateToIsDate',
  'minPriceMinor',
  'maxPriceMinor',
  'page',
  'pageSize',
  'sortBy',
  'order',
]);

function catalogCacheKey(filters, version) {
  const normalized = {};
  for (const field of CACHE_FILTER_FIELDS) {
    if (filters[field] !== undefined) normalized[field] = filters[field];
  }
  const digest = createHash('sha1').update(JSON.stringify(normalized)).digest('hex');
  return `catalog:${version}:${digest}`;
}

function parsePage(value) {
  if (typeof value !== 'string') return null;
  try {
    const page = JSON.parse(value);
    if (!page || !Array.isArray(page.items) || !Number.isSafeInteger(page.total)) return null;
    return page;
  } catch {
    return null;
  }
}

class SearchEventsUseCase {
  constructor({ eventQueryRepository, inventoryRepository, clock, redisSafe = null, logger }) {
    Object.assign(this, { eventQueryRepository, inventoryRepository, clock, redisSafe, logger });
  }

  async execute(query) {
    const filters = buildEventSearchFilters(query, this.clock.now());
    const version = await this.readVersion();
    const key = catalogCacheKey(filters, version);
    let page;
    let fromCache = false;
    if (this.redisSafe) {
      page = parsePage(await this.safeGet(key));
      fromCache = Boolean(page);
    }

    if (!page) page = await this.eventQueryRepository.search(filters);
    let items = page.items.filter(
      (event) => event.status === 'active' && Date.parse(event.startsAt) > Date.parse(filters.now),
    );

    if (fromCache && items.length < page.items.length) {
      page = await this.eventQueryRepository.search(filters);
      items = page.items.filter(
        (event) =>
          event.status === 'active' && Date.parse(event.startsAt) > Date.parse(filters.now),
      );
      await this.safeSet(key, page);
    } else if (!fromCache) {
      await this.safeSet(key, page);
    }

    if (items.length === 0) {
      return { items: [], total: page.total, page: filters.page, pageSize: filters.pageSize };
    }

    // Inventory owns both capacity and availability. Fetch them live in one batch API call.
    const availability = await this.inventoryRepository.listAvailability(
      items.map((event) => event.id),
    );
    const byId = new Map(availability.map((entry) => [entry.eventId, entry]));
    const mergedItems = items.map((event) => {
      const inventory = byId.get(event.id);
      if (
        !inventory ||
        !Number.isSafeInteger(inventory.capacity) ||
        !Number.isSafeInteger(inventory.availableSeats) ||
        inventory.capacity < 0 ||
        inventory.availableSeats < 0 ||
        inventory.availableSeats > inventory.capacity
      ) {
        throw new AppError(
          'SERVICE_UNAVAILABLE',
          'Inventory returned an incomplete event page.',
          503,
        );
      }
      return { ...event, capacity: inventory.capacity, availableSeats: inventory.availableSeats };
    });
    return {
      items: mergedItems,
      total: page.total,
      page: filters.page,
      pageSize: filters.pageSize,
    };
  }

  async readVersion() {
    if (!this.redisSafe) return 0;
    const value = await this.safeGet('catalog:version');
    if (value === null || !/^\d+$/.test(String(value))) return 0;
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) ? parsed : 0;
  }

  async safeGet(key) {
    try {
      return await this.redisSafe.get(key);
    } catch (error) {
      this.logger?.warn?.(
        { error: error.message },
        'Catalog cache read failed; querying PostgreSQL',
      );
      return null;
    }
  }

  async safeSet(key, page) {
    if (!this.redisSafe) return;
    try {
      await this.redisSafe.set(key, JSON.stringify(page), CACHE_TTL_SECONDS);
    } catch (error) {
      this.logger?.warn?.({ error: error.message }, 'Catalog cache write failed');
    }
  }
}

module.exports = { CACHE_TTL_SECONDS, SearchEventsUseCase, catalogCacheKey };
