import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Layout } from './Layout.jsx';
import { AuthProvider } from '../features/auth/AuthContext.jsx';
import { restoreSession } from '../features/auth/auth-api.js';

vi.mock('../features/auth/auth-api.js', () => ({
  loginRequest: vi.fn(),
  registerRequest: vi.fn(),
  changePasswordRequest: vi.fn(),
  restoreSession: vi.fn(),
  logoutRequest: vi.fn(),
}));

function LocationDisplay() {
  const location = useLocation();
  return <output aria-label="Route output">{location.pathname + location.search}</output>;
}

beforeEach(() => {
  restoreSession.mockReset().mockResolvedValue(undefined);
});

describe('Layout', () => {
  it('renders the Event Ticket brand and skip link', () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <Layout>
            <p>Content</p>
          </Layout>
        </AuthProvider>
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: /event ticket/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /skip to main content/i })).toHaveAttribute(
      'href',
      '#main-content',
    );
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main-content');
  });

  it('marks only the matching category link active and preserves venue across header categories', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/events?venue=Jaipur&category=Comedy']}>
        <AuthProvider>
          <Layout>
            <LocationDisplay />
          </Layout>
        </AuthProvider>
      </MemoryRouter>,
    );

    const mainNav = screen.getByRole('navigation', { name: 'Main navigation' });
    expect(within(mainNav).getByRole('link', { name: 'Comedy' })).toHaveClass('is-active');
    expect(within(mainNav).getByRole('link', { name: 'Explore' })).not.toHaveClass('is-active');
    expect(within(mainNav).getByRole('link', { name: 'Movies' })).not.toHaveClass('is-active');

    const categoryNav = screen.getByRole('navigation', { name: 'Explore categories' });
    expect(within(categoryNav).getByRole('link', { name: 'Comedy' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(categoryNav).getByRole('link', { name: 'For you' })).not.toHaveAttribute(
      'aria-current',
      'page',
    );

    await user.click(within(categoryNav).getByRole('link', { name: 'Theatre' }));
    expect(screen.getByLabelText('Route output')).toHaveTextContent(
      '/events?venue=Jaipur&category=Theatre',
    );
  });

  it('renders an interactive footer with city links, auth links, and back-to-top action', async () => {
    const user = userEvent.setup();
    const scrollToSpy = vi.fn();
    vi.stubGlobal('scrollTo', scrollToSpy);

    render(
      <MemoryRouter initialEntries={['/events?category=Music&venue=Mumbai']}>
        <AuthProvider>
          <Layout>
            <LocationDisplay />
          </Layout>
        </AuthProvider>
      </MemoryRouter>,
    );

    const footer = screen.getByRole('contentinfo');
    expect(within(footer).getByRole('link', { name: 'All events' })).toBeInTheDocument();
    expect(within(footer).getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
    expect(within(footer).getByRole('link', { name: 'Create an account' })).toHaveAttribute(
      'href',
      '/register',
    );

    const mumbaiLink = within(footer).getByRole('link', { name: 'Mumbai' });
    expect(mumbaiLink).toHaveAttribute('aria-current', 'page');

    await user.click(within(footer).getByRole('link', { name: 'Bengaluru' }));
    expect(screen.getByLabelText('Route output')).toHaveTextContent(
      '/events?category=Music&venue=Bengaluru',
    );

    await user.click(within(footer).getByRole('button', { name: /back to top/i }));
    expect(scrollToSpy).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }));

    vi.unstubAllGlobals();
  });

  it('shows an interactive account menu and footer account links when signed in', async () => {
    const user = userEvent.setup();
    restoreSession.mockResolvedValue({
      accessToken: 'token-1',
      user: { id: 'u1', name: 'Asha Rao', email: 'asha@example.com', role: 'customer' },
    });

    render(
      <MemoryRouter initialEntries={['/events']}>
        <AuthProvider>
          <Layout>
            <LocationDisplay />
          </Layout>
        </AuthProvider>
      </MemoryRouter>,
    );

    const accountToggle = await screen.findByRole('button', { name: /asha rao/i });
    expect(accountToggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(accountToggle);
    expect(accountToggle).toHaveAttribute('aria-expanded', 'true');

    const accountMenu = screen.getByRole('group', { name: /account menu/i });
    expect(within(accountMenu).getByRole('link', { name: 'Change password' })).toHaveAttribute(
      'href',
      '/change-password',
    );

    const footer = screen.getByRole('contentinfo');
    expect(within(footer).getByRole('link', { name: 'Booking history' })).toHaveAttribute(
      'href',
      '/bookings',
    );
    expect(within(footer).getByRole('link', { name: 'Change password' })).toHaveAttribute(
      'href',
      '/change-password',
    );
  });
});
