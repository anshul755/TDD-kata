import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listEvents } from '../../../api/events.js';
import { addSeats, createEvent, deleteEvent, updateEvent } from '../../../api/admin-events.js';
import { AdminEventsPage } from '../AdminEventsPage.jsx';
import { EventForm } from '../EventForm.jsx';
import { AdminRoute } from '../../../routes/AdminRoute.jsx';
import { rupeesToPaise } from '../../../utils/money.js';

vi.mock('../../../api/events.js', () => ({ listEvents: vi.fn() }));
vi.mock('../../../api/admin-events.js', () => ({
  addSeats: vi.fn(),
  createEvent: vi.fn(),
  deleteEvent: vi.fn(),
  updateEvent: vi.fn(),
}));
vi.mock('../../auth/AuthContext.jsx', () => ({
  useAuth: vi.fn(() => ({ isAuthenticated: true, user: { role: 'customer' } })),
}));

const event = {
  id: 'event-1',
  eventCode: 'SUMMER26',
  name: 'Summer Sounds',
  description: 'Outdoor music',
  venue: 'Central Grounds',
  category: 'Music',
  startsAt: '2030-06-15T18:00:00.000Z',
  unitPriceMinor: 9999,
  currency: 'INR',
  capacity: 100,
  availableSeats: 80,
  status: 'active',
};

function renderWithProviders(ui, { initialEntry = '/admin' } = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  listEvents.mockReset().mockResolvedValue({ items: [event], page: 1, pageSize: 20, total: 1 });
  createEvent.mockReset().mockResolvedValue(event);
  updateEvent.mockReset().mockResolvedValue(event);
  deleteEvent.mockReset().mockResolvedValue(undefined);
  addSeats.mockReset().mockResolvedValue(event);
});

afterEach(() => vi.clearAllMocks());

describe('admin event management', () => {
  it('validates required fields and converts rupees to exact paise', async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(<EventForm onSubmit={onSubmit} />);
    await user.click(screen.getByRole('button', { name: /create event/i }));
    expect(await screen.findByText(/event code is required/i)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(/event code/i), 'SUMMER26');
    await user.type(screen.getByLabelText(/^name/i), 'Summer Sounds');
    await user.type(screen.getByLabelText(/venue/i), 'Central Grounds');
    await user.type(screen.getByLabelText(/category/i), 'Music');
    fireEvent.change(screen.getByLabelText(/starts at/i), {
      target: { value: '2030-06-15T18:00' },
    });
    await user.type(screen.getByLabelText(/price in rupees/i), '99.99');
    await user.type(screen.getByLabelText(/capacity/i), '100');
    await user.click(screen.getByRole('button', { name: /create event/i }));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          unitPriceMinor: 9999,
        }),
      ),
    );
  });

  it('converts decimal input without floating point rounding errors', async () => {
    expect(rupeesToPaise('0.1')).toBe(10);
    expect(rupeesToPaise('0.2')).toBe(20);
    expect(rupeesToPaise('0.3')).toBe(30);
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(<EventForm onSubmit={onSubmit} />);
    await user.type(screen.getByLabelText(/event code/i), 'SUMMER26');
    await user.type(screen.getByLabelText(/^name/i), 'Summer Sounds');
    await user.type(screen.getByLabelText(/venue/i), 'Central Grounds');
    await user.type(screen.getByLabelText(/category/i), 'Music');
    fireEvent.change(screen.getByLabelText(/starts at/i), {
      target: { value: '2030-06-15T18:00' },
    });
    await user.type(screen.getByLabelText(/price in rupees/i), '0.1');
    await user.type(screen.getByLabelText(/capacity/i), '100');
    await user.click(screen.getByRole('button', { name: /create event/i }));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ unitPriceMinor: 10 })),
    );
  });

  it('creates an event and invalidates event queries so the list refreshes', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AdminEventsPage />);
    expect(await screen.findByText('Summer Sounds')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /new event/i }));
    await user.type(screen.getByLabelText(/event code/i), 'FALL2030');
    await user.type(screen.getByLabelText(/^name/i), 'Autumn Live');
    await user.type(screen.getByLabelText(/venue/i), 'City Hall');
    await user.type(screen.getByLabelText(/category/i), 'Music');
    fireEvent.change(screen.getByLabelText(/starts at/i), {
      target: { value: '2030-10-15T18:00' },
    });
    await user.type(screen.getByLabelText(/price in rupees/i), '99.99');
    await user.type(screen.getByLabelText(/capacity/i), '100');
    await user.click(screen.getByRole('button', { name: /create event/i }));
    await waitFor(() =>
      expect(createEvent.mock.calls[0][0]).toEqual(
        expect.objectContaining({
          eventCode: 'FALL2030',
          unitPriceMinor: 9999,
          capacity: 100,
        }),
      ),
    );
    await waitFor(() => expect(listEvents).toHaveBeenCalledTimes(2));
  });

  it('shows duplicate event code errors on the code field', async () => {
    const user = userEvent.setup();
    createEvent.mockRejectedValue({ code: 'EVENT_CODE_TAKEN', message: 'Code exists' });
    renderWithProviders(<AdminEventsPage />);
    await screen.findByText('Summer Sounds');
    await user.click(screen.getByRole('button', { name: /new event/i }));
    await user.type(screen.getByLabelText(/event code/i), 'SUMMER26');
    await user.type(screen.getByLabelText(/^name/i), 'Another Show');
    await user.type(screen.getByLabelText(/venue/i), 'City Hall');
    await user.type(screen.getByLabelText(/category/i), 'Music');
    fireEvent.change(screen.getByLabelText(/starts at/i), {
      target: { value: '2030-10-15T18:00' },
    });
    await user.type(screen.getByLabelText(/price in rupees/i), '99.99');
    await user.type(screen.getByLabelText(/capacity/i), '100');
    await user.click(screen.getByRole('button', { name: /create event/i }));
    expect(await screen.findByLabelText(/event code/i)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText(/code exists/i)).toBeInTheDocument();
  });

  it('requires an in-page confirmation before deleting an event', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AdminEventsPage />);
    await screen.findByText('Summer Sounds');
    await user.click(screen.getByRole('button', { name: /delete summer sounds/i }));
    const dialog = screen.getByRole('dialog', { name: /delete event/i });
    expect(deleteEvent).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: /confirm delete/i }));
    await waitFor(() => expect(deleteEvent.mock.calls[0][0]).toBe('event-1'));
  });

  it('validates add-seats input before calling the API', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AdminEventsPage />);
    await screen.findByText('Summer Sounds');
    await user.click(screen.getByRole('button', { name: /add seats to summer sounds/i }));
    await user.type(screen.getByLabelText(/seats to add/i), '1.5');
    await user.click(screen.getByRole('button', { name: /^add seats$/i }));
    expect(await screen.findByText(/whole number of at least 1/i)).toBeInTheDocument();
    expect(addSeats).not.toHaveBeenCalled();
  });

  it('does not render the admin page for a customer', () => {
    renderWithProviders(
      <AdminRoute>
        <p>Admin event tools</p>
      </AdminRoute>,
    );
    expect(screen.getByRole('heading', { name: /forbidden/i })).toBeInTheDocument();
    expect(screen.queryByText('Admin event tools')).not.toBeInTheDocument();
  });

  it('shows skeleton rows while admin events are loading', async () => {
    let resolveEvents;
    listEvents.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveEvents = resolve;
      }),
    );
    renderWithProviders(<AdminEventsPage />);
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent(/loading events/i);
    expect(status.querySelectorAll('.admin-skeleton-row')).toHaveLength(3);
    resolveEvents({ items: [], page: 1, pageSize: 100, total: 0 });
    expect(await screen.findByText(/no events found/i)).toBeInTheDocument();
  });
});
