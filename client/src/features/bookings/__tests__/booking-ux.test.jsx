import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBooking, listMyBookings } from '../../../api/bookings.js';
import { EventsPage } from '../../events/EventsPage.jsx';
import { MyBookingsPage } from '../MyBookingsPage.jsx';

const mocks = vi.hoisted(() => ({ listEvents: vi.fn(), searchEvents: vi.fn() }));
vi.mock('../../../api/bookings.js', () => ({ createBooking: vi.fn(), listMyBookings: vi.fn() }));
vi.mock('../../../api/events.js', () => mocks);
vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, useSearchParams: () => [new URLSearchParams(), vi.fn()] };
});

const event = {
  id: 'event-1', eventCode: 'LIVE26', name: 'Live Show', description: '', venue: 'Hall',
  category: 'Music', startsAt: '2027-06-15T18:00:00.000Z', unitPriceMinor: 12550,
  currency: 'INR', capacity: 20, availableSeats: 3, status: 'active',
};

function renderWithQuery(ui) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  const rendered = render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
  return { ...rendered, queryClient };
}

function setupEvents() {
  mocks.listEvents.mockResolvedValue({ items: [event], page: 1, pageSize: 20, total: 1 });
  mocks.searchEvents.mockResolvedValue({ items: [event], page: 1, pageSize: 20, total: 1 });
  return renderWithQuery(<EventsPage />);
}

beforeEach(() => {
  vi.stubGlobal('crypto', {
    randomUUID: vi.fn().mockReturnValueOnce('attempt-1').mockReturnValueOnce('attempt-2'),
  });
  vi.spyOn(HTMLElement.prototype, 'focus');
  mocks.listEvents.mockReset();
  mocks.searchEvents.mockReset();
  createBooking.mockReset();
  listMyBookings.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('booking dialog', () => {
  it('opens an accessible dialog with bounded quantity and live total', async () => {
    const user = userEvent.setup();
    setupEvents();
    await user.click(await screen.findByRole('button', { name: 'Book' }));

    const dialog = screen.getByRole('dialog', { name: /book live show/i });
    expect(within(dialog).getByRole('spinbutton')).toHaveValue(1);
    expect(within(dialog).getByText('₹125.50')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /decrease/i })).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: /increase/i })).toBeEnabled();
  });

  it('keeps one idempotency key on retry, but creates a new key after quantity changes', async () => {
    const user = userEvent.setup();
    createBooking.mockRejectedValueOnce(new TypeError('offline'))
      .mockRejectedValueOnce(new TypeError('offline'))
      .mockResolvedValue({ id: 'booking-1', tickets: 2, totalPriceMinor: 25100 });
    setupEvents();
    await user.click(await screen.findByRole('button', { name: 'Book' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /confirm/i }));
    await user.click(await within(dialog).findByRole('button', { name: /retry/i }));
    expect(createBooking).toHaveBeenNthCalledWith(1, 'event-1', 1, 'attempt-1');
    expect(createBooking).toHaveBeenNthCalledWith(2, 'event-1', 1, 'attempt-1');

    await user.click(within(dialog).getByRole('button', { name: /increase/i }));
    await user.click(within(dialog).getByRole('button', { name: /confirm/i }));
    expect(createBooking).toHaveBeenLastCalledWith('event-1', 2, 'attempt-2');
  });

  it.each([
    ['INSUFFICIENT_SEATS', /someone just took those seats/i],
    ['EVENT_STARTED', /event has started/i],
    ['RATE_LIMITED', /too many requests/i],
    ['network error', /network problem interrupted your booking/i],
    ['generic server error', /could not complete your booking/i],
  ])('shows a friendly %s message', async (code, message) => {
    const user = userEvent.setup();
    const error = code === 'network error'
      ? new TypeError('offline')
      : code === 'generic server error'
        ? { code: 'INTERNAL_ERROR', status: 500 }
        : { code, status: code === 'RATE_LIMITED' ? 429 : 409 };
    createBooking.mockRejectedValue(error);
    setupEvents();
    await user.click(await screen.findByRole('button', { name: 'Book' }));
    await user.click(screen.getByRole('button', { name: /confirm/i }));
    expect(await screen.findByText(message)).toBeInTheDocument();
  });

  it('shows success summary and invalidates event and booking queries', async () => {
    const user = userEvent.setup();
    createBooking.mockResolvedValue({
      id: 'booking-1', eventId: event.id, eventName: event.name, eventCode: event.eventCode,
      startsAt: event.startsAt, tickets: 2, unitPriceMinor: event.unitPriceMinor,
      totalPriceMinor: 25100, currency: 'INR', bookedAt: '2027-01-01T00:00:00Z',
      status: 'confirmed', cancelledAt: null,
    });
    listMyBookings.mockResolvedValue({ items: [] });
    const { queryClient } = setupEvents();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    await user.click(await screen.findByRole('button', { name: 'Book' }));
    await user.click(screen.getByRole('button', { name: /increase/i }));
    await user.click(screen.getByRole('button', { name: /confirm/i }));
    expect(await screen.findByText(/booking confirmed/i)).toBeInTheDocument();
    expect(screen.getByText(/2 tickets/i)).toBeInTheDocument();
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ['events'] }));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['my-bookings'] });
  });

  it('supports Escape to close and numeric quantity bounds', async () => {
    const user = userEvent.setup();
    setupEvents();
    await user.click(await screen.findByRole('button', { name: 'Book' }));
    const dialog = screen.getByRole('dialog');
    const input = within(dialog).getByRole('spinbutton');
    fireEvent.change(input, { target: { value: '4' } });
    expect(input).toHaveValue(3);
    fireEvent.change(input, { target: { value: '0' } });
    expect(input).toHaveValue(1);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('my bookings page', () => {
  it('renders booking history details and statuses', async () => {
    listMyBookings.mockResolvedValue({ items: [{
      id: 'b-1', eventName: 'Live Show', eventCode: 'LIVE26', startsAt: event.startsAt,
      tickets: 2, totalPriceMinor: 25100, bookedAt: '2027-01-02T10:00:00Z',
      status: 'cancelled', cancelledAt: '2027-01-03T10:00:00Z',
    }] });
    renderWithQuery(<MyBookingsPage />);
    expect(await screen.findByRole('heading', { name: 'Live Show' })).toBeInTheDocument();
    expect(screen.getByText('LIVE26')).toBeInTheDocument();
    expect(screen.getByText(/cancelled/i)).toBeInTheDocument();
    expect(screen.getByText('₹251.00')).toBeInTheDocument();
    expect(within(screen.getByRole('article', { name: /live show booking/i })).getByText('2')).toBeInTheDocument();
  });

  it('shows the empty bookings state', async () => {
    listMyBookings.mockResolvedValue({ items: [] });
    renderWithQuery(<MyBookingsPage />);
    expect(await screen.findByText(/no bookings yet/i)).toBeInTheDocument();
  });
});
