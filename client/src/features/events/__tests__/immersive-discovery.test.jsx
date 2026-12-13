import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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

  it('shows clean event copy without an admission notice banner on listings or previews', async () => {
    const user = userEvent.setup();
    listEvents.mockResolvedValueOnce({
      items: [
        {
          ...events[0],
          name: 'A night of stand-up (Demo listing)',
          eventCode: 'DEMO_STANDUP',
          description:
            'DEMO LISTING: sample inventory only; inspired by current India event categories. Not an official ticket or valid entry pass. Stand-up comedy.',
        },
        { ...events[1], name: 'Indie by the sea (Demo screening)' },
      ],
      page: 1,
      pageSize: 20,
      total: 2,
    });
    renderDiscovery();

    expect(
      await screen.findByRole('heading', { name: 'A night of stand-up', exact: true }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
    expect(screen.queryByText(/reservations here do not grant entry/i)).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Indie by the sea', exact: true }),
    ).toBeInTheDocument();
    expect(screen.getByText('Stand-up comedy.')).toBeInTheDocument();
    expect(screen.queryByText(/demo|sample inventory/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'View details for A night of stand-up' }));
    const dialog = screen.getByRole('dialog', { name: 'A night of stand-up' });
    expect(dialog).toHaveTextContent('Stand-up comedy.');
    expect(dialog).not.toHaveTextContent(/reservations here do not grant entry/i);
    expect(dialog).not.toHaveTextContent(/demo|sample inventory/i);
  });

  it('provides an accessible custom sort dropdown that updates event sorting', async () => {
    const user = userEvent.setup();
    renderDiscovery();

    await screen.findByRole('heading', { name: /a night of stand-up/i });
    const sortTrigger = screen.getByRole('combobox', { name: /sort events/i });
    expect(sortTrigger).toHaveAttribute('aria-expanded', 'false');
    expect(sortTrigger).toHaveTextContent('Soonest');

    await user.click(sortTrigger);
    expect(sortTrigger).toHaveAttribute('aria-expanded', 'true');
    const listbox = screen.getByRole('listbox', { name: /sort events/i });
    expect(listbox).toHaveClass('is-open');
    expect(within(listbox).getByRole('option', { name: 'Soonest' })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    await user.click(within(listbox).getByRole('option', { name: 'Price: low to high' }));
    await waitFor(() =>
      expect(searchEvents).toHaveBeenLastCalledWith(
        expect.objectContaining({ sortBy: 'price', order: 'asc' }),
      ),
    );
    expect(sortTrigger).toHaveAttribute('aria-expanded', 'false');
    expect(listbox).not.toHaveClass('is-open');
    expect(listbox).toHaveAttribute('aria-hidden', 'true');
    expect(sortTrigger).toHaveTextContent('Price: low to high');
    expect(sortTrigger).toHaveFocus();

    await user.click(sortTrigger);
    await user.keyboard('{ArrowDown}{Escape}');
    expect(screen.queryByRole('listbox', { name: /sort events/i })).not.toBeInTheDocument();
    expect(listbox).not.toHaveClass('is-open');
    expect(sortTrigger).toHaveFocus();

    await user.click(sortTrigger);
    await user.click(document.body);
    expect(screen.queryByRole('listbox', { name: /sort events/i })).not.toBeInTheDocument();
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

  it('updates category rail edge fade classes and scroll controls cleanly when overflowing', async () => {
    renderDiscovery();
    const nav = await screen.findByRole('navigation', { name: 'Event categories' });
    const rail = nav.querySelector('.category-rail');
    expect(rail).not.toBeNull();

    Object.defineProperty(rail, 'clientWidth', { configurable: true, value: 600 });
    Object.defineProperty(rail, 'scrollWidth', { configurable: true, value: 1100 });
    Object.defineProperty(rail, 'scrollLeft', { configurable: true, writable: true, value: 0 });

    fireEvent.scroll(rail);
    await waitFor(() => expect(rail).toHaveClass('can-scroll-right'));
    expect(rail).not.toHaveClass('can-scroll-left');

    const prevButton = screen.getByRole('button', { name: 'Scroll categories left' });
    const nextButton = screen.getByRole('button', { name: 'Scroll categories right' });
    expect(prevButton).toBeDisabled();
    expect(nextButton).toBeEnabled();
    expect(prevButton.querySelector('svg')).not.toBeNull();
    expect(nextButton.querySelector('svg')).not.toBeNull();

    rail.scrollLeft = 200;
    fireEvent.scroll(rail);
    await waitFor(() => expect(rail).toHaveClass('can-scroll-left'));
    expect(rail).toHaveClass('can-scroll-right');
    expect(prevButton).toBeEnabled();

    rail.scrollLeft = 500;
    fireEvent.scroll(rail);
    await waitFor(() => expect(rail).not.toHaveClass('can-scroll-right'));
    expect(rail).toHaveClass('can-scroll-left');
    expect(nextButton).toBeDisabled();
  });
});
