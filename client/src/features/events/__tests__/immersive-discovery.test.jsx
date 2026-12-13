import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { listEvents, searchEvents } from '../../../api/events.js';
import { EventsPage } from '../EventsPage.jsx';

vi.mock('../../../api/events.js', () => ({
  listEvents: vi.fn(),
  searchEvents: vi.fn(),
}));

const events = [
  {
    id: 'comedy-1',
    eventCode: 'LAUGH1',
    name: 'A night of stand-up',
    description: 'Live comedy',
    venue: 'The Playhouse',
    category: 'Comedy',
    startsAt: '2027-01-18T19:30:00.000Z',
    unitPriceMinor: 79900,
    currency: 'INR',
    capacity: 90,
    availableSeats: 12,
    status: 'active',
  },
  {
    id: 'music-1',
    eventCode: 'LIVE01',
    name: 'Indie by the sea',
    description: 'Live music',
    venue: 'Harbour Arena',
    category: 'Music',
    startsAt: '2027-01-20T18:00:00.000Z',
    unitPriceMinor: 149900,
    currency: 'INR',
    capacity: 300,
    availableSeats: 42,
    status: 'active',
  },
];

function renderDiscovery() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/events']}>
        <EventsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  listEvents.mockReset().mockResolvedValue({ items: events, page: 1, pageSize: 20, total: 2 });
  searchEvents.mockReset().mockResolvedValue({ items: events, page: 1, pageSize: 20, total: 2 });
});

describe('immersive event discovery', () => {
  it('shows category artwork and lets keyboard users preview a card before booking', async () => {
    const user = userEvent.setup();
    renderDiscovery();
    const feature = await screen.findByRole('region', { name: 'Featured upcoming event' });
    expect(feature.querySelector('img')).toHaveAttribute('src', '/events-art/comedy.jpg');
    const card = screen.getByRole('article', { name: 'Indie by the sea event' });
    const preview = within(card).getByRole('button', { name: 'View details for Indie by the sea' });
    expect(preview.querySelector('img')).toHaveAttribute('src', '/events-art/music.jpg');
    preview.focus();
    await user.keyboard('{Enter}');
    const dialog = screen.getByRole('dialog', { name: 'Indie by the sea' });
    expect(dialog).toHaveTextContent('Harbour Arena');
    expect(dialog).toHaveTextContent('42 seats');
    expect(dialog.querySelector('img')).toHaveAttribute('src', '/events-art/music.jpg');
    await user.keyboard('{Escape}');
    expect(preview).toHaveFocus();
    await user.click(preview);
    await user.click(screen.getByRole('button', { name: 'Choose tickets' }));
    expect(screen.getByRole('spinbutton', { name: 'Tickets' })).toHaveValue(1);
  });

  it('allows a sold-out event to be previewed without offering tickets', async () => {
    listEvents.mockResolvedValueOnce({
      items: [events[0], { ...events[1], availableSeats: 0 }],
      page: 1,
      pageSize: 20,
      total: 2,
    });
    renderDiscovery();
    await userEvent.click(
      await screen.findByRole('button', { name: 'View details for Indie by the sea' }),
    );
    expect(screen.getByRole('dialog')).toHaveTextContent('Sold out');
    expect(screen.queryByRole('button', { name: 'Choose tickets' })).not.toBeInTheDocument();
  });

  it('offers quick category filters for concerts, comedy and cinema', async () => {
    const user = userEvent.setup();
    renderDiscovery();

    await screen.findByRole('heading', { name: /a night of stand-up/i });
    await user.click(screen.getByRole('button', { name: /comedy/i }));

    await waitFor(() =>
      expect(searchEvents).toHaveBeenLastCalledWith(
        expect.objectContaining({ category: 'Comedy' }),
      ),
    );
    expect(screen.getByRole('button', { name: /comedy/i })).toHaveAttribute('aria-pressed', 'true');
  });

  it('offers quick filters for additional popular live event categories', async () => {
    const user = userEvent.setup();
    renderDiscovery();

    await screen.findByRole('heading', { name: /a night of stand-up/i });
    await user.click(screen.getByRole('button', { name: /festivals/i }));

    await waitFor(() =>
      expect(searchEvents).toHaveBeenLastCalledWith(
        expect.objectContaining({ category: 'Festivals' }),
      ),
    );
    expect(screen.getByRole('button', { name: /festivals/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: /food & drink/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /workshops/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /exhibitions/i })).toBeInTheDocument();
  });

  it('clearly labels sample event data and availability as demo-only', async () => {
    listEvents.mockResolvedValueOnce({
      items: [
        {
          ...events[0],
          description: 'DEMO LISTING: sample inventory only. Not an official ticket offer.',
        },
      ],
      page: 1,
      pageSize: 20,
      total: 1,
    });
    renderDiscovery();

    expect(await screen.findByRole('note')).toHaveTextContent(
      /demo catalog.*sample ticket availability.*not official tickets/i,
    );
  });

  it('keeps advanced filters tucked away until requested', async () => {
    const user = userEvent.setup();
    renderDiscovery();

    await screen.findByRole('heading', { name: /a night of stand-up/i });
    expect(screen.queryByRole('textbox', { name: /venue/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /filters/i }));
    expect(screen.getByRole('textbox', { name: /venue/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /filters/i })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('presents a featured event and the full upcoming event list', async () => {
    renderDiscovery();

    expect(
      await screen.findByRole('heading', { name: /a night of stand-up/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/upcoming near you/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /all upcoming events/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /indie by the sea/i })).toBeInTheDocument();
  });
});
