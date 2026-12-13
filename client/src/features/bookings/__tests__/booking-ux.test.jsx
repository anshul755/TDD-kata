import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cancelBooking, createBooking, listMyBookings } from '../../../api/bookings.js';
import { EventsPage } from '../../events/EventsPage.jsx';
import { MyBookingsPage } from '../MyBookingsPage.jsx';

const mocks = vi.hoisted(() => ({ listEvents: vi.fn(), searchEvents: vi.fn() }));
vi.mock('../../../api/bookings.js', () => ({
  cancelBooking: vi.fn(),
  createBooking: vi.fn(),
  listMyBookings: vi.fn(),
}));
vi.mock('../../../api/events.js', () => mocks);
vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, useSearchParams: () => [new URLSearchParams(), vi.fn()] };
});

const event = {
  id: 'event-1',
  eventCode: 'LIVE26',
  name: 'Live Show',
  description: '',
  venue: 'Hall',
  category: 'Music',
  startsAt: '2027-06-15T18:00:00.000Z',
  unitPriceMinor: 12550,
  currency: 'INR',
  capacity: 20,
  availableSeats: 3,
  status: 'active',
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
  cancelBooking.mockReset();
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
    createBooking
      .mockRejectedValueOnce(new TypeError('offline'))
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
    const error =
      code === 'network error'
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
      id: 'booking-1',
      eventId: event.id,
      eventName: event.name,
      eventCode: event.eventCode,
      startsAt: event.startsAt,
      tickets: 2,
      unitPriceMinor: event.unitPriceMinor,
      totalPriceMinor: 25100,
      currency: 'INR',
      bookedAt: '2027-01-01T00:00:00Z',
      status: 'confirmed',
      cancelledAt: null,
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
    listMyBookings.mockResolvedValue({
      items: [
        {
          id: 'b-1',
          eventName: 'Live Show',
          eventCode: 'LIVE26',
          startsAt: event.startsAt,
          tickets: 2,
          totalPriceMinor: 25100,
          bookedAt: '2027-01-02T10:00:00Z',
          status: 'cancelled',
          cancelledAt: '2027-01-03T10:00:00Z',
        },
      ],
    });
    renderWithQuery(<MyBookingsPage />);
    expect(await screen.findByRole('heading', { name: 'Live Show' })).toBeInTheDocument();
    expect(screen.getByText('LIVE26')).toBeInTheDocument();
    expect(screen.getByText('Cancelled')).toBeInTheDocument();
    expect(screen.getByText(/cancelled at/i)).toBeInTheDocument();
    expect(screen.getByText('₹251.00')).toBeInTheDocument();
    expect(
      within(screen.getByRole('article', { name: /live show booking/i })).getByText('2'),
    ).toBeInTheDocument();
  });

  it('shows the empty bookings state', async () => {
    listMyBookings.mockResolvedValue({ items: [] });
    renderWithQuery(<MyBookingsPage />);
    expect(await screen.findByText(/no bookings yet/i)).toBeInTheDocument();
  });

  it('only shows cancellation for confirmed bookings whose event has not started', async () => {
    listMyBookings.mockResolvedValue({
      items: [
        {
          id: 'upcoming',
          eventName: 'Upcoming Show',
          eventCode: 'UP',
          startsAt: new Date(Date.now() + 86400000).toISOString(),
          tickets: 2,
          totalPriceMinor: 25000,
          bookedAt: new Date().toISOString(),
          status: 'confirmed',
          cancelledAt: null,
        },
        {
          id: 'started',
          eventName: 'Started Show',
          eventCode: 'ST',
          startsAt: new Date(Date.now() - 86400000).toISOString(),
          tickets: 1,
          totalPriceMinor: 12500,
          bookedAt: new Date().toISOString(),
          status: 'confirmed',
          cancelledAt: null,
        },
        {
          id: 'cancelled',
          eventName: 'Old Show',
          eventCode: 'OLD',
          startsAt: new Date(Date.now() + 86400000).toISOString(),
          tickets: 1,
          totalPriceMinor: 12500,
          bookedAt: new Date().toISOString(),
          status: 'cancelled',
          cancelledAt: new Date().toISOString(),
        },
      ],
    });
    renderWithQuery(<MyBookingsPage />);

    const upcoming = await screen.findByRole('article', { name: /upcoming show booking/i });
    const started = screen.getByRole('article', { name: /started show booking/i });
    const cancelled = screen.getByRole('article', { name: /old show booking/i });
    expect(within(upcoming).getByRole('button', { name: /cancel booking/i })).toBeInTheDocument();
    expect(
      within(started).queryByRole('button', { name: /cancel booking/i }),
    ).not.toBeInTheDocument();
    expect(
      within(cancelled).queryByRole('button', { name: /cancel booking/i }),
    ).not.toBeInTheDocument();
  });

  it('shows the confirmation dialog and keeps the booking when requested', async () => {
    const user = userEvent.setup();
    listMyBookings.mockResolvedValue({
      items: [
        {
          id: 'b-1',
          eventName: 'Live Show',
          eventCode: 'LIVE26',
          startsAt: new Date(Date.now() + 86400000).toISOString(),
          tickets: 2,
          totalPriceMinor: 25100,
          bookedAt: new Date().toISOString(),
          status: 'confirmed',
          cancelledAt: null,
        },
      ],
    });
    renderWithQuery(<MyBookingsPage />);
    const card = await screen.findByRole('article', { name: /live show booking/i });
    await user.click(within(card).getByRole('button', { name: /cancel booking/i }));

    const dialog = screen.getByRole('dialog', { name: /cancel booking/i });
    expect(dialog).toHaveTextContent(/2 tickets.*Live Show/i);
    await user.click(within(dialog).getByRole('button', { name: /keep booking/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(cancelBooking).not.toHaveBeenCalled();
  });

  it('cancels successfully, updates the list, invalidates queries and announces the result', async () => {
    const user = userEvent.setup();
    const confirmed = {
      id: 'b-1',
      eventName: 'Live Show',
      eventCode: 'LIVE26',
      startsAt: new Date(Date.now() + 86400000).toISOString(),
      tickets: 2,
      totalPriceMinor: 25100,
      bookedAt: new Date().toISOString(),
      status: 'confirmed',
      cancelledAt: null,
    };
    const cancelled = { ...confirmed, status: 'cancelled', cancelledAt: new Date().toISOString() };
    let current = [confirmed];
    listMyBookings.mockImplementation(async () => ({ items: current }));
    cancelBooking.mockImplementation(async () => {
      current = [cancelled];
      return cancelled;
    });
    const { queryClient } = renderWithQuery(<MyBookingsPage />);
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    const card = await screen.findByRole('article', { name: /live show booking/i });
    await user.click(within(card).getByRole('button', { name: /cancel booking/i }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: /cancel booking/i }),
    );

    expect(await screen.findByRole('status')).toHaveTextContent(/booking cancelled/i);
    expect(await screen.findByText('Cancelled')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /cancel booking/i })).not.toBeInTheDocument();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['my-bookings'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['events'] });
  });

  it.each([
    ['EVENT_STARTED', /event has started/i],
    ['ALREADY_CANCELLED', /already cancelled/i],
    ['NOT_BOOKING_OWNER', /cannot cancel this booking/i],
    ['network', /network problem/i],
  ])('shows a friendly cancellation error for %s', async (code, message) => {
    const user = userEvent.setup();
    const booking = {
      id: 'b-1',
      eventName: 'Live Show',
      eventCode: 'LIVE26',
      startsAt: new Date(Date.now() + 86400000).toISOString(),
      tickets: 2,
      totalPriceMinor: 25100,
      bookedAt: new Date().toISOString(),
      status: 'confirmed',
      cancelledAt: null,
    };
    listMyBookings.mockResolvedValue({ items: [booking] });
    cancelBooking.mockRejectedValue(
      code === 'network'
        ? new TypeError('offline')
        : { code, status: code === 'NOT_BOOKING_OWNER' ? 403 : 409 },
    );
    renderWithQuery(<MyBookingsPage />);
    const card = await screen.findByRole('article', { name: /live show booking/i });
    await user.click(within(card).getByRole('button', { name: /cancel booking/i }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: /cancel booking/i }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
  });

  it('refreshes the booking list when the server reports it was already cancelled', async () => {
    const user = userEvent.setup();
    const booking = {
      id: 'b-1',
      eventName: 'Live Show',
      eventCode: 'LIVE26',
      startsAt: new Date(Date.now() + 86400000).toISOString(),
      tickets: 2,
      totalPriceMinor: 25100,
      bookedAt: new Date().toISOString(),
      status: 'confirmed',
      cancelledAt: null,
    };
    const cancelled = { ...booking, status: 'cancelled', cancelledAt: new Date().toISOString() };
    listMyBookings
      .mockResolvedValueOnce({ items: [booking] })
      .mockResolvedValue({ items: [cancelled] });
    cancelBooking.mockRejectedValue({ code: 'ALREADY_CANCELLED', status: 409 });
    renderWithQuery(<MyBookingsPage />);
    const card = await screen.findByRole('article', { name: /live show booking/i });
    await user.click(within(card).getByRole('button', { name: /cancel booking/i }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: /cancel booking/i }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(/already cancelled/i);
    await waitFor(() => expect(screen.getByText('Cancelled')).toBeInTheDocument());
    expect(listMyBookings).toHaveBeenCalledTimes(2);
  });

  it('prevents double submit while a cancellation request is pending', async () => {
    const user = userEvent.setup();
    let resolveCancellation;
    cancelBooking.mockReturnValue(
      new Promise((resolve) => {
        resolveCancellation = resolve;
      }),
    );
    listMyBookings.mockResolvedValue({
      items: [
        {
          id: 'b-1',
          eventName: 'Live Show',
          eventCode: 'LIVE26',
          startsAt: new Date(Date.now() + 86400000).toISOString(),
          tickets: 2,
          totalPriceMinor: 25100,
          bookedAt: new Date().toISOString(),
          status: 'confirmed',
          cancelledAt: null,
        },
      ],
    });
    renderWithQuery(<MyBookingsPage />);
    const card = await screen.findByRole('article', { name: /live show booking/i });
    await user.click(within(card).getByRole('button', { name: /cancel booking/i }));
    const confirm = within(screen.getByRole('dialog')).getByRole('button', {
      name: /cancel booking/i,
    });
    await user.click(confirm);
    expect(confirm).toBeDisabled();
    await user.click(confirm);
    expect(cancelBooking).toHaveBeenCalledTimes(1);
    resolveCancellation({ id: 'b-1', status: 'cancelled' });
  });

  it('shows skeleton placeholders while bookings are loading', async () => {
    let resolveBookings;
    listMyBookings.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveBookings = resolve;
      }),
    );
    renderWithQuery(<MyBookingsPage />);
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent(/loading your bookings/i);
    expect(status.querySelectorAll('.booking-skeleton-card')).toHaveLength(2);
    resolveBookings({ items: [] });
    expect(await screen.findByText(/no bookings yet/i)).toBeInTheDocument();
  });
});
