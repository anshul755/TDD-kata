class InventoryServiceClient {
  constructor({ baseUrl, serviceToken, fetchImpl = fetch }) {
    this.baseUrl = baseUrl;
    this.serviceToken = serviceToken;
    this.fetchImpl = fetchImpl;
  }

  async initialize(eventId, capacity, { correlationId } = {}) {
    await this.request('/internal/v1/inventory/events', {
      method: 'POST',
      body: JSON.stringify({ eventId, capacity }),
      correlationId,
    });
  }

  async remove(eventId, { correlationId } = {}) {
    await this.request(`/internal/v1/inventory/events/${encodeURIComponent(eventId)}`, {
      method: 'DELETE',
      correlationId,
    });
  }

  async request(path, { method, body, correlationId }) {
    const headers = {
      Accept: 'application/json',
      'X-Service-Token': this.serviceToken,
    };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (correlationId) headers['X-Request-Id'] = correlationId;
    const response = await this.fetchImpl(new URL(path, this.baseUrl).toString(), { method, headers, body });
    if (!response.ok) {
      throw new Error(`Inventory service returned HTTP ${response.status}.`);
    }
  }
}

module.exports = { InventoryServiceClient };
