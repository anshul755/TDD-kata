const { AppError } = require('../../../platform/errors');

class BookingServiceClient {
  constructor({ baseUrl, serviceToken, fetchImpl = fetch }) {
    this.baseUrl = baseUrl;
    this.serviceToken = serviceToken;
    this.fetchImpl = fetchImpl;
  }

  async countConfirmedBookings(eventId, { correlationId } = {}) {
    const response = await this.fetchImpl(
      new URL(`/internal/v1/events/${encodeURIComponent(eventId)}/confirmed-booking-count`, this.baseUrl),
      { headers: { Accept: 'application/json', 'X-Service-Token': this.serviceToken, ...(correlationId ? { 'X-Request-Id': correlationId } : {}) } },
    );
    if (!response.ok) throw new AppError('SERVICE_UNAVAILABLE', 'Booking service is unavailable.', 503);
    const body = await response.json();
    if (!Number.isSafeInteger(body.count) || body.count < 0) {
      throw new AppError('SERVICE_UNAVAILABLE', 'Booking service returned an invalid response.', 503);
    }
    return body.count;
  }
}

module.exports = { BookingServiceClient };
