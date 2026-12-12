const { AppError } = require('../../../platform/errors');

class InventoryServiceClient {
  constructor({ baseUrl, serviceToken, fetchImpl = fetch }) {
    this.baseUrl = baseUrl;
    this.serviceToken = serviceToken;
    this.fetchImpl = fetchImpl;
  }

  async initialize(eventId, capacity, { correlationId, event } = {}) {
    await this.request('/internal/v1/inventory/events', {
      method: 'POST',
      body: JSON.stringify({ eventId, capacity, ...(event ? { event: this.projection(event) } : {}) }),
      correlationId,
    });
  }

  async updateEventProjection(eventId, event, { correlationId } = {}) {
    await this.request(`/internal/v1/inventory/events/${encodeURIComponent(eventId)}/catalog-projection`, {
      method: 'PUT',
      body: JSON.stringify(this.projection(event)),
      correlationId,
    });
  }

  projection(event) {
    return {
      eventCode: event.eventCode,
      name: event.name,
      description: event.description || '',
      venue: event.venue,
      category: event.category,
      startsAt: event.startsAt,
      unitPriceMinor: event.unitPriceMinor,
      currency: event.currency || 'INR',
      status: event.status || 'active',
    };
  }

  async remove(eventId, { correlationId } = {}) {
    await this.request(`/internal/v1/inventory/events/${encodeURIComponent(eventId)}`, {
      method: 'DELETE',
      correlationId,
    });
  }

  async get(eventId, { correlationId } = {}) {
    return this.request(`/internal/v1/inventory/events/${encodeURIComponent(eventId)}`, {
      method: 'GET', correlationId, expectJson: true,
    });
  }

  async listAvailability(eventIds, { correlationId } = {}) {
    const query = new URLSearchParams({ eventIds: eventIds.join(',') });
    const result = await this.request(`/internal/v1/inventory/events?${query}`, {
      method: 'GET', correlationId, expectJson: true,
    });
    if (!Array.isArray(result.items)) {
      throw new AppError('SERVICE_UNAVAILABLE', 'Inventory returned an invalid availability response.', 503);
    }
    return result.items;
  }

  async request(path, { method, body, correlationId, expectJson = false }) {
    const headers = {
      Accept: 'application/json',
      'X-Service-Token': this.serviceToken,
    };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (correlationId) headers['X-Request-Id'] = correlationId;
    const response = await this.fetchImpl(new URL(path, this.baseUrl).toString(), { method, headers, body });
    if (!response.ok) {
      throw new AppError('SERVICE_UNAVAILABLE', `Inventory service returned HTTP ${response.status}.`, 503);
    }
    if (expectJson) return response.json();
  }
}

module.exports = { InventoryServiceClient };
