import { del, post, put } from './http.js';

export function createEvent(event) {
  return post('/api/events', event);
}

export function updateEvent(eventId, changes) {
  return put(`/api/events/${encodeURIComponent(eventId)}`, changes);
}

export function deleteEvent(eventId) {
  return del(`/api/events/${encodeURIComponent(eventId)}`);
}

export function addSeats(eventId, body) {
  return post(`/api/events/${encodeURIComponent(eventId)}/add-seats`, body);
}
