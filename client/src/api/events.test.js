import { describe, expect, it, vi } from 'vitest';
import { get } from './http.js';
import { listEvents, searchEvents } from './events.js';

vi.mock('./http.js', () => ({ get: vi.fn() }));

describe('event API functions', () => {
  it('lists with only non-empty pagination parameters', async () => {
    await listEvents({ page: 2, pageSize: 20, name: '' });
    expect(get).toHaveBeenCalledWith('/api/events?page=2&pageSize=20');
  });

  it('builds search query parameters and omits empty values', async () => {
    await searchEvents({ name: 'Summer', venue: '', category: undefined, minPriceMinor: 0, page: 1 });
    expect(get).toHaveBeenCalledWith('/api/events/search?name=Summer&minPriceMinor=0&page=1');
  });
});
