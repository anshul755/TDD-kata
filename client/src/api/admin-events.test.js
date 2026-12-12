import { afterEach, describe, expect, it, vi } from 'vitest';
import { del, post, put } from './http.js';
import { addSeats, createEvent, deleteEvent, updateEvent } from './admin-events.js';

vi.mock('./http.js', () => ({
  del: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
}));

afterEach(() => vi.clearAllMocks());

describe('admin event API', () => {
  it('calls the public event management routes', async () => {
    await createEvent({ name: 'Launch' });
    await updateEvent('event-1', { name: 'Launch 2' });
    await deleteEvent('event-1');
    await addSeats('event-1', { seats: 10 });

    expect(post).toHaveBeenNthCalledWith(1, '/api/events', { name: 'Launch' });
    expect(put).toHaveBeenCalledWith('/api/events/event-1', { name: 'Launch 2' });
    expect(del).toHaveBeenCalledWith('/api/events/event-1');
    expect(post).toHaveBeenNthCalledWith(2, '/api/events/event-1/add-seats', { seats: 10 });
  });
});
