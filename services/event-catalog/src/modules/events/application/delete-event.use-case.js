const { buildEvent } = require('../../messaging/domain/event-envelope');

class DeleteEventUseCase {
  constructor({ eventRepository, outboxRepository, transaction, clock }) {
    Object.assign(this, { eventRepository, outboxRepository, transaction, clock });
  }

  execute(id, { correlationId } = {}) {
    return this.transaction(async (client) => {
      const event = await this.eventRepository.findByIdForUpdate(client, id);
      await this.eventRepository.softDelete(client, id);
      await this.outboxRepository.add(client, buildEvent('EventDeleted', id, { eventId: id }, { correlationId, clock: this.clock }));
      return event;
    });
  }
}

module.exports = { DeleteEventUseCase };
