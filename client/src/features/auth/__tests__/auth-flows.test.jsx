import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { AuthProvider } from '../AuthContext.jsx';
import {
  loginRequest,
  registerRequest,
  changePasswordRequest,
  restoreSession,
  logoutRequest,
} from '../auth-api.js';
import { AppRoutes } from '../../../routes/AppRoutes.jsx';
import { request } from '../../../api/http.js';
import { listEvents, searchEvents } from '../../../api/events.js';
import { listMyBookings } from '../../../api/bookings.js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('../../../api/events.js', () => ({
  listEvents: vi.fn(),
  searchEvents: vi.fn(),
}));

vi.mock('../../../api/bookings.js', () => ({
  cancelBooking: vi.fn(),
  createBooking: vi.fn(),
  listMyBookings: vi.fn(),
}));

vi.mock('../auth-api.js', () => ({
  loginRequest: vi.fn(),
  registerRequest: vi.fn(),
  changePasswordRequest: vi.fn(),
  restoreSession: vi.fn(),
  logoutRequest: vi.fn(),
}));

const customer = {
  id: 'user-1',
  name: 'Asha Rao',
  email: 'asha@example.com',
  role: 'customer',
  mustChangePassword: false,
};

function LocationProbe() {
  const location = useLocation();
  return <output aria-label="Current route">{location.pathname}</output>;
}

function UnauthorizedRequestProbe() {
  const run = () => request('/api/bookings/me').catch(() => undefined);
  return (
    <button onClick={run} type="button">
      Simulate expired session
    </button>
  );
}

function renderApp(initialEntry = '/login', { withRequestProbe = false } = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <AuthProvider>
          <AppRoutes />
          {withRequestProbe && <UnauthorizedRequestProbe />}
          <LocationProbe />
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function submitLogin(user, { email = customer.email, password = 'Pass1234' } = {}) {
  await user.type(await screen.findByLabelText(/email/i), email);
  await user.type(screen.getByLabelText(/password/i), password);
  await user.click(screen.getByRole('button', { name: /log in/i }));
}

beforeEach(() => {
  restoreSession.mockReset().mockResolvedValue(undefined);
  logoutRequest.mockReset().mockResolvedValue(undefined);
  loginRequest.mockReset();
  registerRequest.mockReset();
  changePasswordRequest.mockReset();
  listEvents.mockReset().mockResolvedValue({ items: [], page: 1, pageSize: 20, total: 0 });
  searchEvents.mockReset().mockResolvedValue({ items: [], page: 1, pageSize: 20, total: 0 });
  listMyBookings.mockReset().mockResolvedValue({ items: [] });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('authentication flows', () => {
  it('waits for session restoration on reload and keeps the protected page', async () => {
    let finish;
    restoreSession.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    renderApp('/bookings');
    expect(screen.getByLabelText('Current route')).toHaveTextContent('/bookings');
    expect(listMyBookings).not.toHaveBeenCalled();
    finish({ user: customer, accessToken: 'memory-token' });
    expect(await screen.findByRole('heading', { name: /your bookings/i })).toBeInTheDocument();
    expect(screen.getByLabelText('Current route')).toHaveTextContent('/bookings');
  });

  it('keeps a failed restore private and lets the user retry a temporary outage', async () => {
    restoreSession
      .mockRejectedValueOnce({ status: 503 })
      .mockResolvedValueOnce({ user: customer, accessToken: 'memory-token' });
    renderApp('/bookings');
    await userEvent.click(await screen.findByRole('button', { name: /retry/i }));
    expect(await screen.findByRole('heading', { name: /your bookings/i })).toBeInTheDocument();
  });

  it('does not show protected data when the cookie has expired', async () => {
    restoreSession.mockRejectedValueOnce({ status: 401 });
    renderApp('/bookings');
    expect(await screen.findByText(/session expired/i)).toBeInTheDocument();
    expect(listMyBookings).not.toHaveBeenCalled();
  });

  it('logs in and navigates to the requested protected page', async () => {
    const user = userEvent.setup();
    loginRequest.mockResolvedValue({ accessToken: 'memory-token', user: customer });
    renderApp('/bookings');

    await submitLogin(user);

    expect(await screen.findByRole('heading', { name: /your bookings/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /log out/i })).toBeInTheDocument();
  });

  it('shows a friendly invalid-credentials message on login failure', async () => {
    const user = userEvent.setup();
    loginRequest.mockRejectedValue({ code: 'INVALID_CREDENTIALS', status: 401 });
    renderApp();

    await submitLogin(user);

    expect(await screen.findByRole('alert')).toHaveTextContent(/email or password/i);
  });

  it('shows live password policy hints and validates registration', async () => {
    const user = userEvent.setup();
    renderApp('/register');
    await user.type(screen.getByLabelText(/name/i), 'Asha Rao');
    await user.type(screen.getByLabelText(/email/i), customer.email);
    await user.type(screen.getByLabelText(/password/i), 'weak');

    expect(screen.getByText(/at least 8 characters/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/password/i);
    expect(registerRequest).not.toHaveBeenCalled();
  });

  it('maps EMAIL_TAKEN to a friendly registration message', async () => {
    const user = userEvent.setup();
    registerRequest.mockRejectedValue({ code: 'EMAIL_TAKEN', status: 409 });
    renderApp('/register');
    await user.type(screen.getByLabelText(/name/i), 'Asha Rao');
    await user.type(screen.getByLabelText(/email/i), customer.email);
    await user.type(screen.getByLabelText(/password/i), 'Pass1234');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/already has an account/i);
  });

  it('logs in automatically after a successful registration', async () => {
    const user = userEvent.setup();
    registerRequest.mockResolvedValue({ user: customer });
    loginRequest.mockResolvedValue({ accessToken: 'memory-token', user: customer });
    renderApp('/register');
    await user.type(screen.getByLabelText(/name/i), 'Asha Rao');
    await user.type(screen.getByLabelText(/email/i), customer.email);
    await user.type(screen.getByLabelText(/password/i), 'Pass1234');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(
      await screen.findByRole('heading', { name: /find your next good time/i }),
    ).toBeInTheDocument();
    expect(loginRequest).toHaveBeenCalledWith({ email: customer.email, password: 'Pass1234' });
  });

  it('redirects an unauthenticated user away from protected routes', async () => {
    renderApp('/bookings');

    expect(await screen.findByRole('heading', { name: /log in/i })).toBeInTheDocument();
    expect(screen.getByLabelText('Current route')).toHaveTextContent('/login');
  });

  it('shows Forbidden when a customer follows an admin route', async () => {
    const user = userEvent.setup();
    loginRequest.mockResolvedValue({ accessToken: 'memory-token', user: customer });
    renderApp('/admin');
    await submitLogin(user);

    expect(await screen.findByRole('heading', { name: /forbidden/i })).toBeInTheDocument();
  });

  it('logs out and clears the in-memory session', async () => {
    const user = userEvent.setup();
    loginRequest.mockResolvedValue({ accessToken: 'memory-token', user: customer });
    renderApp();
    await submitLogin(user);
    await user.click(await screen.findByRole('button', { name: /log out/i }));

    expect(await screen.findByRole('heading', { name: /log in/i })).toBeInTheDocument();
    expect(logoutRequest).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('link', { name: /my bookings/i })).not.toBeInTheDocument();
  });

  it('routes must-change-password users to the password form', async () => {
    const user = userEvent.setup();
    loginRequest.mockResolvedValue({
      accessToken: 'memory-token',
      user: { ...customer, mustChangePassword: true },
    });
    renderApp('/events');
    await submitLogin(user);

    expect(
      await screen.findByRole('heading', { name: /change your password/i }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Current route')).toHaveTextContent('/change-password');
  });

  it('establishes a fresh session after changing the password', async () => {
    const user = userEvent.setup();
    restoreSession.mockResolvedValueOnce({
      user: { ...customer, mustChangePassword: true },
      accessToken: 'old',
    });
    loginRequest.mockResolvedValueOnce({ user: customer, accessToken: 'new' });
    renderApp('/events');
    await user.type(await screen.findByLabelText(/current password/i), 'Pass1234');
    await user.type(screen.getByLabelText(/new password/i), 'NewPass1234');
    await user.click(screen.getByRole('button', { name: /save new password/i }));
    await waitFor(() =>
      expect(loginRequest).toHaveBeenCalledWith({ email: customer.email, password: 'NewPass1234' }),
    );
  });

  it('never writes an access token to browser storage', async () => {
    const user = userEvent.setup();
    const storageWrite = vi.spyOn(Storage.prototype, 'setItem');
    loginRequest.mockResolvedValue({ accessToken: 'memory-token', user: customer });
    renderApp();
    await submitLogin(user);

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /log out/i })).toBeInTheDocument(),
    );
    expect(storageWrite).not.toHaveBeenCalled();
  });

  it('clears auth and redirects with a Session expired message on an authenticated 401', async () => {
    const user = userEvent.setup();
    loginRequest.mockResolvedValue({ accessToken: 'memory-token', user: customer });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({ code: 'UNAUTHENTICATED', message: 'Expired', requestId: 'req-1' }),
      }),
    );
    renderApp('/login', { withRequestProbe: true });
    await submitLogin(user);
    await user.click(await screen.findByRole('button', { name: /simulate expired session/i }));

    expect(await screen.findByText(/session expired/i)).toBeInTheDocument();
    expect(screen.getByLabelText('Current route')).toHaveTextContent('/login');
    expect(screen.queryByRole('button', { name: /log out/i })).not.toBeInTheDocument();
  });

  it('shows inline field validation errors on login without native browser tooltips', async () => {
    const user = userEvent.setup();
    renderApp('/login');

    const emailInput = await screen.findByLabelText(/email/i);
    const form = emailInput.closest('form');
    expect(form).toHaveAttribute('novalidate');

    await user.click(screen.getByRole('button', { name: /log in/i }));
    expect(await screen.findByText(/enter your email address/i)).toBeInTheDocument();
    expect(screen.getByText(/enter your password/i)).toBeInTheDocument();
    expect(emailInput).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText(/^password/i)).toHaveAttribute('aria-invalid', 'true');
    expect(loginRequest).not.toHaveBeenCalled();

    await user.type(emailInput, 'asha@example.com');
    expect(screen.queryByText(/enter your email address/i)).not.toBeInTheDocument();
    expect(emailInput).toHaveAttribute('aria-invalid', 'false');
  });

  it('shows inline field validation errors on registration for empty or invalid fields', async () => {
    const user = userEvent.setup();
    renderApp('/register');

    const nameInput = await screen.findByLabelText(/name/i);
    const form = nameInput.closest('form');
    expect(form).toHaveAttribute('novalidate');

    await user.click(screen.getByRole('button', { name: /create account/i }));
    expect(await screen.findByText(/enter your name/i)).toBeInTheDocument();
    expect(screen.getByText(/enter your email address/i)).toBeInTheDocument();
    expect(screen.getByText(/choose a password that meets each requirement/i)).toBeInTheDocument();
    expect(nameInput).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText(/email/i)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText(/^password/i)).toHaveAttribute('aria-invalid', 'true');
    expect(registerRequest).not.toHaveBeenCalled();
  });

  it('shows inline field validation errors on change-password without native browser tooltips', async () => {
    const user = userEvent.setup();
    restoreSession.mockResolvedValueOnce({
      user: { ...customer, mustChangePassword: true },
      accessToken: 'old',
    });
    renderApp('/change-password');

    const currentInput = await screen.findByLabelText(/current password/i);
    const form = currentInput.closest('form');
    expect(form).toHaveAttribute('novalidate');

    await user.click(screen.getByRole('button', { name: /save new password/i }));
    expect(await screen.findByText(/enter your current password/i)).toBeInTheDocument();
    expect(screen.getByText(/enter a new password/i)).toBeInTheDocument();
    expect(currentInput).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText(/new password/i)).toHaveAttribute('aria-invalid', 'true');
    expect(changePasswordRequest).not.toHaveBeenCalled();

    await user.type(currentInput, 'Pass1234');
    await user.type(screen.getByLabelText(/new password/i), 'Pass1234');
    await user.click(screen.getByRole('button', { name: /save new password/i }));
    expect(await screen.findByText(/different from your current one/i)).toBeInTheDocument();
    expect(changePasswordRequest).not.toHaveBeenCalled();
  });
});
