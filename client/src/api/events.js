import { get } from './http.js';

function buildQuery(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) return;
    query.set(key, String(value));
  });
  return query.toString();
}

export function listEvents(params = {}) {
  const query = buildQuery(params);
  return get(`/api/events${query ? `?${query}` : ''}`);
}

export function searchEvents(params = {}) {
  const query = buildQuery(params);
  return get(`/api/events/search${query ? `?${query}` : ''}`);
}
