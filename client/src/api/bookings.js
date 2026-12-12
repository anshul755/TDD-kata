import { get, post } from './http.js';

export function createBooking(eventId, tickets, idempotencyKey) {
  return post(`/api/events/${encodeURIComponent(eventId)}/book`, { tickets }, {
    headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
  });
}

export function listMyBookings() {
  return get('/api/bookings/me');
}

export function cancelBooking(bookingId) {
  return post(`/api/bookings/${encodeURIComponent(bookingId)}/cancel`, undefined);
}
