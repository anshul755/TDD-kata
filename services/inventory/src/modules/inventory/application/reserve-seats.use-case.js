const { buildEvent } = require('../../messaging/domain/event-envelope');
const { EventNotFoundError, EventStartedError } = require('../../../platform/errors');

class ReserveSeatsUseCase {
  constructor({ eventRepository, inventoryRepository, outboxRepository, transaction, clock }) {
    Object.assign(this, { eventRepository, inventoryRepository, outboxRepository, transaction, clock });
  }

  execute({ reservationId, eventId, tickets }, { correlationId } = {}) {
    return this.transaction(async (client) => {
      const event = await this.eventRepository.findByIdForUpdate(client, eventId);
      if (!event || event.status !== 'active') throw new EventNotFoundError();
      const currentTime = this.clock.now();
      if (new Date(event.startsAt).getTime() <= currentTime.getTime()) throw new EventStartedError();
      const inventory = await this.inventoryRepository.reserve(client, { reservationId, eventId, tickets });
      if (!inventory.replayed) {
        await this.outboxRepository.add(client, buildEvent('InventoryReservationConfirmed', eventId, {
          reservationId, eventId, tickets, availableSeats: inventory.availableSeats,
        }, { correlationId, clock: this.clock }));
      }
      return inventory;
    });
  }

  release(reservationId, { correlationId } = {}) {
    return this.transaction(async (client) => {
      const released = await this.inventoryRepository.release(client, reservationId);
      if (released) {
        await this.outboxRepository.add(client, buildEvent('InventoryReservationReleased', released.eventId, {
          reservationId, eventId: released.eventId, tickets: released.tickets,
        }, { correlationId, clock: this.clock }));
      }
      return released;
    });
  }
}

module.exports = { ReserveSeatsUseCase };
