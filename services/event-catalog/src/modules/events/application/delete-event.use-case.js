const { buildEvent } = require('../../messaging/domain/event-envelope');

class DeleteEventUseCase {
  constructor({ eventRepository, inventoryRepository, outboxRepository, transaction, clock }) {
    Object.assign(this, { eventRepository, inventoryRepository, outboxRepository, transaction, clock });
  }

  async execute(id, { correlationId } = {}) {
    const deleted = await this.transaction(async (client) => {
      const event = await this.eventRepository.findByIdForUpdate(client, id);
      await this.eventRepository.softDelete(client, id);
      await this.outboxRepository.add(client, buildEvent('EventDeleted', id, { eventId: id }, { correlationId, clock: this.clock }));
      return event;
    });
    if (this.inventoryRepository?.updateEventProjection) {
      await this.inventoryRepository.updateEventProjection(id, { ...deleted, status: 'deleted' }, { correlationId });
    }
    return deleted;
  }
}

module.exports = { DeleteEventUseCase };
