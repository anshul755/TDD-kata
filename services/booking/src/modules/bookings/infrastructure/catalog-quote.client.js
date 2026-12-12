const { AppError } = require('../../../platform/errors');

class CatalogQuoteClient {
  constructor({ baseUrl, serviceToken, fetchImpl = fetch }) {
    Object.assign(this, { baseUrl, serviceToken, fetchImpl });
  }

  async getBookingQuote(eventId, { correlationId } = {}) {
    let response;
    try {
      response = await this.fetchImpl(
        new URL(`/internal/v1/events/${encodeURIComponent(eventId)}/booking-quote`, this.baseUrl),
        { headers: { Accept: 'application/json', 'X-Service-Token': this.serviceToken, ...(correlationId ? { 'X-Request-Id': correlationId } : {}) } },
      );
    } catch {
      throw new AppError('SERVICE_UNAVAILABLE', 'Event Catalog service is unavailable.', 503);
    }
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      throw new AppError(body?.code || 'SERVICE_UNAVAILABLE', body?.message || 'Event quote is unavailable.', response.status);
    }
    if (!body || !body.id || !body.name || !body.eventCode || !body.startsAt || !Number.isSafeInteger(Number(body.unitPriceMinor))) {
      throw new AppError('SERVICE_UNAVAILABLE', 'Event Catalog returned an invalid booking quote.', 503);
    }
    return body;
  }
}

module.exports = { CatalogQuoteClient };
