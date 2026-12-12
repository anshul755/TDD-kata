const { afterEach, describe, expect, it } = require('@jest/globals');
const { InventoryServiceClient } = require('../infrastructure/inventory-service.client');

afterEach(() => jest.restoreAllMocks());

describe('InventoryServiceClient', () => {
  it('sends an authenticated idempotent initialize command', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({ ok: true, status: 204 });
    const client = new InventoryServiceClient({ baseUrl: 'http://inventory:4103', serviceToken: 'secret' });
    await client.initialize('event-1', 25, { correlationId: 'request-1' });
    expect(fetchMock).toHaveBeenCalledWith('http://inventory:4103/internal/v1/inventory/events', expect.objectContaining({
      method: 'POST',
      headers: expect.objectContaining({ 'X-Service-Token': 'secret', 'X-Request-Id': 'request-1' }),
      body: JSON.stringify({ eventId: 'event-1', capacity: 25 }),
    }));
  });

  it('sends a compensation command for a Catalog transaction failure', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({ ok: true, status: 204 });
    const client = new InventoryServiceClient({ baseUrl: 'http://inventory:4103', serviceToken: 'secret' });
    await client.remove('event-1', { correlationId: 'request-1' });
    expect(fetchMock).toHaveBeenCalledWith('http://inventory:4103/internal/v1/inventory/events/event-1', expect.objectContaining({ method: 'DELETE' }));
  });

  it('fetches fresh availability for a page of event ids through the internal API', async () => {
    const items = [{ eventId: 'event-1', capacity: 20, availableSeats: 7 }];
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ items }),
    });
    const client = new InventoryServiceClient({ baseUrl: 'http://inventory:4103', serviceToken: 'secret' });
    await expect(client.listAvailability(['event-1'], { correlationId: 'request-1' })).resolves.toEqual(items);
    expect(fetchMock).toHaveBeenCalledWith(
      'http://inventory:4103/internal/v1/inventory/events?eventIds=event-1',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({ 'X-Service-Token': 'secret', 'X-Request-Id': 'request-1' }),
      }),
    );
  });
});
