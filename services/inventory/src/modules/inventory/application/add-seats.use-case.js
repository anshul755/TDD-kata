const { buildEvent } = require('../../messaging/domain/event-envelope');
const { EventNotFoundError, EventStartedError } = require('../../../platform/errors');

class AddSeatsUseCase {
  constructor({ eventRepository, inventoryRepository, outboxRepository, transaction, clock }) {
    Object.assign(this, { eventRepository, inventoryRepository, outboxRepository, transaction, clock });
  }

  execute(eventId, seats, { correlationId } = {}) {
    return this.transaction(async (client) => {
      const event = await this.eventRepository.findByIdForUpdate(client, eventId);
      if (!event || event.status !== 'active') throw new EventNotFoundError();
      if (event.startsAt.getTime() <= this.clock.now().getTime()) throw new EventStartedError();
      const inventory = await this.inventoryRepository.addSeats(client, eventId, seats);
      if (!inventory) throw new EventNotFoundError();
      await this.outboxRepository.add(client, buildEvent('SeatsAdded', eventId, {
        eventId,
        seatsAdded: seats,
        capacity: inventory.capacity,
        availableSeats: inventory.availableSeats,
      }, { correlationId, clock: this.clock }));
      return {
        id: event.eventId || event.id,
        eventCode: event.eventCode,
        name: event.name,
        description: event.description,
        venue: event.venue,
        category: event.category,
        startsAt: event.startsAt.toISOString(),
        unitPriceMinor: Number(event.unitPriceMinor),
        currency: event.currency,
        capacity: inventory.capacity,
        availableSeats: inventory.availableSeats,
        status: event.status,
      };
    });
  }
}

module.exports = { AddSeatsUseCase };
