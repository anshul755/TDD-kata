import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cancelBooking, createBooking, listMyBookings } from './bookings.js';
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

  it('cancels a booking through the gateway API', async () => {
    post.mockResolvedValue({ id: 'booking-1', status: 'cancelled' });

    await cancelBooking('booking-1');

    expect(post).toHaveBeenCalledWith('/api/bookings/booking-1/cancel', undefined);
  });
});
