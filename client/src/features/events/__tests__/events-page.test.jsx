import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listEvents, searchEvents } from '../../../api/events.js';
import { EventCard } from '../EventCard.jsx';
import { EventsPage } from '../EventsPage.jsx';
import { rupeesToPaise } from '../../../utils/money.js';

vi.mock('../../../api/events.js', () => ({
  listEvents: vi.fn(),
  searchEvents: vi.fn(),
}));

const event = {
  id: 'event-1',
  eventCode: 'SUMMER26',
  name: 'Summer Sounds',
  description: 'Outdoor live music',
  venue: 'Central Grounds',
  category: 'Music',
  startsAt: '2027-06-15T18:00:00.000Z',
  unitPriceMinor: 150000,
  currency: 'INR',
  capacity: 500,
  availableSeats: 80,
  status: 'active',
};

function renderEvents(initialEntry = '/events') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <EventsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  listEvents.mockReset().mockResolvedValue({ items: [event], page: 1, pageSize: 20, total: 1 });
  searchEvents.mockReset().mockResolvedValue({ items: [event], page: 1, pageSize: 20, total: 1 });
});

afterEach(() => vi.useRealTimers());

describe('event discovery', () => {
  it('renders Event cards from API data', async () => {
    renderEvents();
    expect(await screen.findByRole('heading', { name: 'Summer Sounds' })).toBeInTheDocument();
    expect(screen.getByText('SUMMER26')).toBeInTheDocument();
    expect(screen.getByText('Central Grounds')).toBeInTheDocument();
    expect(screen.getByText('₹1,500.00')).toBeInTheDocument();
    expect(screen.getByText(/UTC/i)).toBeInTheDocument();
  });

  it('debounces filters and sends rupee values converted to paise', async () => {
    const user = userEvent.setup();
    renderEvents();
    await screen.findByRole('heading', { name: 'Summer Sounds' });
    await user.type(screen.getByRole('searchbox', { name: /search events/i }), 'Summer');
    await user.click(screen.getByRole('button', { name: /filters/i }));
    await user.type(screen.getByRole('spinbutton', { name: /minimum price/i }), '1500');
    await waitFor(
      () =>
        expect(searchEvents).toHaveBeenCalledWith(
          expect.objectContaining({
            name: 'Summer',
            minPriceMinor: 150000,
            page: 1,
            pageSize: 20,
          }),
        ),
      { timeout: 2000 },
    );
  });

  it('converts rupees to paise without floating point rounding', () => {
    expect(rupeesToPaise('1500')).toBe(150000);
    expect(rupeesToPaise('99.05')).toBe(9905);
    expect(rupeesToPaise('1.999')).toBeNull();
  });

  it('disables booking for sold-out and already-started events', () => {
    const { rerender } = render(
      <EventCard
        event={{ ...event, availableSeats: 0 }}
        now={Date.parse('2027-01-01T00:00:00Z')}
      />,
    );
    expect(screen.getByText('Sold out')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Book' })).toBeDisabled();
    rerender(<EventCard event={event} now={Date.parse('2027-06-16T00:00:00Z')} />);
    expect(screen.getByText(/event started/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /event started/i })).toBeDisabled();
  });

  it('shows the empty state', async () => {
    listEvents.mockResolvedValueOnce({ items: [], page: 1, pageSize: 20, total: 0 });
    renderEvents();
    expect(await screen.findByText(/no plans match/i)).toBeInTheDocument();
  });

  it('shows an error and retries the failed request', async () => {
    searchEvents.mockRejectedValueOnce(new Error('Network unavailable'));
    renderEvents('/events?name=summer');
    expect(await screen.findByText(/couldn't load the good stuff/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByRole('heading', { name: 'Summer Sounds' })).toBeInTheDocument();
    expect(searchEvents).toHaveBeenCalledTimes(2);
  });

  it('paginates results and requests the next page', async () => {
    listEvents.mockResolvedValue({ items: [event], page: 1, pageSize: 20, total: 45 });
    renderEvents();
    await screen.findByRole('heading', { name: 'Summer Sounds' });
    await userEvent.click(screen.getByRole('button', { name: /next/i }));
    await waitFor(() => expect(listEvents).toHaveBeenLastCalledWith({ page: 2, pageSize: 20 }));
    expect(screen.getByText(/page 2 of 3/i)).toBeInTheDocument();
  });

  it('shows an invalid range and makes no request for it', async () => {
    renderEvents('/events?minPrice=2000&maxPrice=1000');
    expect(
      await screen.findByText(/minimum price must be less than or equal to maximum price/i),
    ).toBeInTheDocument();
    expect(listEvents).not.toHaveBeenCalled();
    expect(searchEvents).not.toHaveBeenCalled();
  });
});
