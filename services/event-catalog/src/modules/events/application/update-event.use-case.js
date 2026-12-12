const { buildEvent } = require('../../messaging/domain/event-envelope');
const { Event } = require('../domain/event');
const { EventHasBookingsError } = require('../domain/errors');

class UpdateEventUseCase {
  constructor({ eventRepository, bookingRepository, inventoryRepository, outboxRepository, transaction, clock }) {
    Object.assign(this, { eventRepository, bookingRepository, inventoryRepository, outboxRepository, transaction, clock });
  }

  execute(id, changes, { correlationId } = {}) {
    return this.transaction(async (client) => {
      const current = await this.eventRepository.findByIdForUpdate(client, id);
      const inventory = await this.inventoryRepository.get(id, { correlationId });
      const merged = { ...current, ...changes, ...inventory, id: current.id };
      if (changes.startsAt && Date.parse(changes.startsAt) !== Date.parse(current.startsAt)) {
        if (await this.bookingRepository.countConfirmedBookings(current.id, { correlationId })) {
          throw new EventHasBookingsError();
        }
      }
      const event = Event.create(merged, { clock: this.clock, idGenerator: () => current.id });
      const updated = await this.eventRepository.update(client, event);
      const envelope = buildEvent('EventUpdated', id, {
        eventId: id,
        eventCode: updated.eventCode,
        name: updated.name,
        startsAt: updated.startsAt,
        unitPriceMinor: updated.unitPriceMinor,
      }, { correlationId, clock: this.clock });
      await this.outboxRepository.add(client, envelope);
      return { ...updated, ...inventory };
    }).then(async (updated) => {
      if (this.inventoryRepository.updateEventProjection) {
        await this.inventoryRepository.updateEventProjection(id, updated, { correlationId });
      }
      return updated;
    });
  }
}

module.exports = { UpdateEventUseCase };
