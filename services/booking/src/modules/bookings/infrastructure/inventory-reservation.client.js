const { AppError } = require('../../../platform/errors');

class InventoryReservationClient {
  constructor({ baseUrl, serviceToken, fetchImpl = fetch }) {
    Object.assign(this, { baseUrl, serviceToken, fetchImpl });
  }

  async reserve({ eventId, reservationId, tickets }, { correlationId } = {}) {
    return this.request('/internal/v1/inventory/reservations', {
      method: 'POST',
      body: JSON.stringify({ eventId, reservationId, tickets }),
      correlationId,
    });
  }

  async release({ reservationId }, { correlationId } = {}) {
    return this.request(`/internal/v1/inventory/reservations/${encodeURIComponent(reservationId)}`, {
      method: 'DELETE', correlationId,
    });
  }

  async request(path, { method, body, correlationId }) {
    let response;
    try {
      response = await this.fetchImpl(new URL(path, this.baseUrl), {
        method,
        headers: {
          Accept: 'application/json',
          'X-Service-Token': this.serviceToken,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
          ...(correlationId ? { 'X-Request-Id': correlationId } : {}),
        },
        body,
      });
    } catch {
      throw new AppError('SERVICE_UNAVAILABLE', 'Inventory service is unavailable.', 503);
    }
    if (response.status === 204) return undefined;
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      throw new AppError(payload?.code || 'SERVICE_UNAVAILABLE', payload?.message || 'Inventory request failed.', response.status);
    }
    return payload;
  }
}

module.exports = { InventoryReservationClient };
