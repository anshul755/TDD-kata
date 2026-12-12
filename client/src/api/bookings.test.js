import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createBooking, listMyBookings } from './bookings.js';
import { post, get } from './http.js';

vi.mock('./http.js', () => ({ post: vi.fn(), get: vi.fn() }));

describe('booking API', () => {
  beforeEach(() => vi.clearAllMocks());

  it('creates a booking with tickets and the idempotency header', async () => {
    post.mockResolvedValue({ id: 'booking-1' });

    await createBooking('event-1', 2, 'attempt-key');

    expect(post).toHaveBeenCalledWith('/api/events/event-1/book', { tickets: 2 }, {
      headers: { 'Idempotency-Key': 'attempt-key' },
    });
  });

  it('lists the current user bookings through the gateway API', async () => {
    get.mockResolvedValue({ items: [] });

    await listMyBookings();

    expect(get).toHaveBeenCalledWith('/api/bookings/me');
  });
});
