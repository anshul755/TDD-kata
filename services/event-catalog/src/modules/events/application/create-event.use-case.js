const { buildEvent } = require('../../messaging/domain/event-envelope');
const { Event } = require('../domain/event');
const { InventoryUnavailableError } = require('../../../platform/errors');

class CreateEventUseCase {
  constructor({ eventRepository, inventoryRepository, outboxRepository, transaction, clock, idGenerator, logger }) {
    this.eventRepository = eventRepository;
    this.inventoryRepository = inventoryRepository;
    this.outboxRepository = outboxRepository;
    this.transaction = transaction;
    this.clock = clock;
    this.idGenerator = idGenerator;
    this.logger = logger;
  }

  async execute(command, { correlationId } = {}) {
    const event = Event.create(command, { clock: this.clock, idGenerator: this.idGenerator });

    try {
      await this.inventoryRepository.initialize(event.id, event.capacity, { correlationId, event });
    } catch (error) {
      await this.compensateInventory(event.id, correlationId);
      throw new InventoryUnavailableError(error);
    }

    try {
      return await this.transaction(async (client) => {
        const created = await this.eventRepository.insert(client, event);
        const envelope = buildEvent('EventCreated', event.id, {
          eventId: event.id,
          eventCode: event.eventCode,
          name: event.name,
          startsAt: event.startsAt,
          unitPriceMinor: event.unitPriceMinor,
          capacity: event.capacity,
        }, { correlationId, clock: this.clock });
        await this.outboxRepository.add(client, envelope);
        return created;
      });
    } catch (error) {
      await this.compensateInventory(event.id, correlationId, error);
      throw error;
    }
  }

  async compensateInventory(eventId, correlationId, originalError) {
    try {
      await this.inventoryRepository.remove(eventId, { correlationId });
    } catch (compensationError) {
      if (originalError) originalError.compensationError = compensationError;
      this.logger?.error?.({ eventId }, 'Inventory cleanup compensation failed');
    }
  }
}

module.exports = { CreateEventUseCase };
