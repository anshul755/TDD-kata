const { AppError } = require('../../../platform/errors');
const { buildEventSearchFilters } = require('./event-search-filters');

class SearchEventsUseCase {
  constructor({ eventQueryRepository, inventoryRepository, clock }) {
    Object.assign(this, { eventQueryRepository, inventoryRepository, clock });
  }

  async execute(query) {
    const filters = buildEventSearchFilters(query, this.clock.now());
    const page = await this.eventQueryRepository.search(filters);
    if (page.items.length === 0) {
      return { ...page, page: filters.page, pageSize: filters.pageSize };
    }
    const availability = await this.inventoryRepository.listAvailability(page.items.map((event) => event.id));
    const byId = new Map(availability.map((entry) => [entry.eventId, entry]));
    const items = page.items.map((event) => {
      const inventory = byId.get(event.id);
      if (!inventory || !Number.isSafeInteger(inventory.capacity) || !Number.isSafeInteger(inventory.availableSeats)
        || inventory.capacity < 0 || inventory.availableSeats < 0 || inventory.availableSeats > inventory.capacity) {
        throw new AppError('SERVICE_UNAVAILABLE', 'Inventory returned an incomplete event page.', 503);
      }
      return { ...event, capacity: inventory.capacity, availableSeats: inventory.availableSeats };
    });
    return { items, total: page.total, page: filters.page, pageSize: filters.pageSize };
  }
}

module.exports = { SearchEventsUseCase };
