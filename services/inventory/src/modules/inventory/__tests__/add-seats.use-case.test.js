const { describe, expect, it } = require('@jest/globals');
const { AddSeatsUseCase } = require('../application/add-seats.use-case');

const eventId = '10000000-0000-4000-8000-000000000001';
const event = {
  id: eventId, eventCode: 'SUMMER26', name: 'Summer Sounds', description: 'Live music',
  venue: 'Central Hall', category: 'Music', startsAt: new Date('2027-06-15T18:00:00.000Z'),
  unitPriceMinor: 150000, currency: 'INR', status: 'active',
};
const clock = { now: () => new Date('2027-01-01T00:00:00.000Z') };

function setup({ projection = event, inventory = { capacity: 10, availableSeats: 4 } } = {}) {
  const calls = [];
  const client = { id: 'inventory-transaction-client' };
  const dependencies = {
    eventRepository: {
      findByIdForUpdate: jest.fn(async (receivedClient, id) => {
        calls.push(['event.lock', receivedClient, id]);
        return projection;
      }),
    },
    inventoryRepository: {
      addSeats: jest.fn(async (receivedClient, id, seats) => {
        calls.push(['inventory.add', receivedClient, id, seats]);
        return { ...inventory, capacity: inventory.capacity + seats, availableSeats: inventory.availableSeats + seats };
      }),
    },
    outboxRepository: { add: jest.fn(async (receivedClient, envelope) => calls.push(['outbox.add', receivedClient, envelope])) },
    transaction: jest.fn(async (work) => {
      calls.push(['transaction.begin']);
      const result = await work(client);
      calls.push(['transaction.commit']);
      return result;
    }),
    clock,
  };
  return { calls, dependencies, useCase: new AddSeatsUseCase(dependencies) };
}

describe('AddSeatsUseCase', () => {
  it('locks the event projection before updating inventory and writing SeatsAdded', async () => {
    const { calls, dependencies, useCase } = setup();
    const dto = await useCase.execute(eventId, 6, { correlationId: 'request-1' });
    expect(calls.map(([name]) => name)).toEqual(['transaction.begin', 'event.lock', 'inventory.add', 'outbox.add', 'transaction.commit']);
    expect(dto).toMatchObject({ ...event, id: eventId, startsAt: '2027-06-15T18:00:00.000Z', capacity: 16, availableSeats: 10 });
    expect(calls[3][2]).toMatchObject({
      eventType: 'SeatsAdded', aggregateId: eventId,
      payload: { eventId, seatsAdded: 6, capacity: 16, availableSeats: 10 },
    });
    expect(dependencies.inventoryRepository.addSeats).toHaveBeenCalledWith(expect.anything(), eventId, 6);
  });

  it('rejects missing or deleted events without changing inventory', async () => {
    for (const projection of [null, { ...event, status: 'deleted' }]) {
      const { dependencies, useCase } = setup({ projection });
      await expect(useCase.execute(eventId, 1)).rejects.toMatchObject({ code: 'EVENT_NOT_FOUND', httpStatus: 404 });
      expect(dependencies.inventoryRepository.addSeats).not.toHaveBeenCalled();
      expect(dependencies.outboxRepository.add).not.toHaveBeenCalled();
    }
  });

  it('rejects started events without changing inventory', async () => {
    const { dependencies, useCase } = setup({ projection: { ...event, startsAt: new Date('2026-12-31T23:59:59.000Z') } });
    await expect(useCase.execute(eventId, 1)).rejects.toMatchObject({ code: 'EVENT_STARTED', httpStatus: 409 });
    expect(dependencies.inventoryRepository.addSeats).not.toHaveBeenCalled();
    expect(dependencies.outboxRepository.add).not.toHaveBeenCalled();
  });
});
