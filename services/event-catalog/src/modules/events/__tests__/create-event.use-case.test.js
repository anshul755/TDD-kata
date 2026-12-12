const { describe, expect, it } = require('@jest/globals');
const { CreateEventUseCase } = require('../application/create-event.use-case');

const command = {
  eventCode: ' summer26 ',
  name: ' Summer Sounds ',
  description: ' Outdoor music ',
  venue: ' Central Grounds ',
  category: ' Music ',
  startsAt: '2027-06-15T18:00:00Z',
  unitPriceMinor: 150000,
  capacity: 500,
};
const clock = { now: () => new Date('2027-01-01T00:00:00.000Z') };

function buildUseCase(overrides = {}) {
  const calls = [];
  const client = { name: 'catalog-transaction-client' };
  const dependencies = {
    eventRepository: { insert: jest.fn(async (receivedClient, event) => {
      calls.push(['event.insert', receivedClient]);
      return event;
    }) },
    inventoryRepository: {
      initialize: jest.fn(async (eventId, capacity) => calls.push(['inventory.initialize', eventId, capacity])),
      remove: jest.fn(async (eventId) => calls.push(['inventory.remove', eventId])),
    },
    outboxRepository: { add: jest.fn(async (receivedClient, envelope) => calls.push(['outbox.add', receivedClient, envelope])) },
    transaction: jest.fn(async (work) => {
      calls.push(['transaction.begin']);
      const result = await work(client);
      calls.push(['transaction.commit']);
      return result;
    }),
    clock,
    idGenerator: () => '00000000-0000-4000-8000-000000000001',
    ...overrides,
  };
  return { calls, dependencies, useCase: new CreateEventUseCase(dependencies) };
}

describe('CreateEventUseCase', () => {
  it('initializes inventory, then stores event and outbox in one Catalog transaction', async () => {
    const { calls, dependencies, useCase } = buildUseCase();
    const event = await useCase.execute(command);
    expect(calls.map(([name]) => name)).toEqual([
      'inventory.initialize', 'transaction.begin', 'event.insert', 'outbox.add', 'transaction.commit',
    ]);
    expect(dependencies.eventRepository.insert).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'catalog-transaction-client' }),
      expect.objectContaining({ eventCode: 'SUMMER26' }),
    );
    expect(dependencies.outboxRepository.add.mock.calls[0][1]).toMatchObject({
      eventType: 'EventCreated',
      payload: {
        eventId: event.id,
        eventCode: 'SUMMER26',
        name: 'Summer Sounds',
        startsAt: '2027-06-15T18:00:00Z',
        unitPriceMinor: 150000,
        capacity: 500,
      },
    });
    expect(event.availableSeats).toBe(500);
  });

  it('does not persist Catalog state if Inventory initialization fails', async () => {
    const inventoryRepository = {
      initialize: jest.fn().mockRejectedValue(new Error('Inventory unavailable')),
      remove: jest.fn(),
    };
    const { dependencies, useCase } = buildUseCase({ inventoryRepository });
    await expect(useCase.execute(command)).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE', httpStatus: 503 });
    expect(dependencies.transaction).not.toHaveBeenCalled();
    expect(dependencies.eventRepository.insert).not.toHaveBeenCalled();
    expect(dependencies.outboxRepository.add).not.toHaveBeenCalled();
  });

  it('compensates Inventory if Catalog persistence fails', async () => {
    const eventRepository = { insert: jest.fn().mockRejectedValue(new Error('Catalog write failed')) };
    const inventoryRepository = { initialize: jest.fn(), remove: jest.fn() };
    const { useCase } = buildUseCase({ eventRepository, inventoryRepository });
    await expect(useCase.execute(command)).rejects.toThrow('Catalog write failed');
    expect(inventoryRepository.remove).toHaveBeenCalledWith(
      '00000000-0000-4000-8000-000000000001',
      expect.objectContaining({ correlationId: undefined }),
    );
  });
});
