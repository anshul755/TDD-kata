import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, expect, it } from 'vitest';
import { Layout } from './Layout.jsx';
import { AuthProvider } from '../features/auth/AuthContext.jsx';

function Address() {
  const location = useLocation();
  return <output aria-label="Current page">{location.pathname + location.search}</output>;
}

function renderLayout() {
  return render(
    <MemoryRouter initialEntries={['/events?category=Music&page=2']}>
      <AuthProvider>
        <Layout>
          <Address />
        </Layout>
      </AuthProvider>
    </MemoryRouter>,
  );
}

afterEach(() => {
  localStorage.removeItem('etb-theme');
  delete document.documentElement.dataset.theme;
});

it('remembers light and dark mode across mounts', async () => {
  localStorage.setItem('etb-theme', 'light');
  const user = userEvent.setup();
  const layout = renderLayout();
  await user.click(screen.getByRole('button', { name: /switch to dark mode/i }));
  expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
  layout.unmount();
  renderLayout();
  await user.click(screen.getByRole('button', { name: /switch to light mode/i }));
  expect(localStorage.getItem('etb-theme')).toBe('light');
});

it('uses the city selector to filter events while preserving the current category', async () => {
  const user = userEvent.setup();
  renderLayout();
  await user.click(screen.getByRole('button', { name: /all cities/i }));
  await user.click(screen.getByRole('button', { name: 'Jaipur' }));
  expect(screen.getByLabelText('Current page')).toHaveTextContent(
    '/events?category=Music&venue=Jaipur',
  );
  expect(screen.getByRole('button', { name: /jaipur/i })).toHaveAttribute('aria-expanded', 'false');
});

it('supports keyboard navigation and outside click to close the city dropdown', async () => {
  const user = userEvent.setup();
  renderLayout();
  const trigger = screen.getByRole('button', { name: /all cities/i });
  await user.click(trigger);

  await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');
  expect(screen.getByLabelText('Current page')).toHaveTextContent(
    '/events?category=Music&venue=Delhi',
  );
  expect(screen.getByRole('button', { name: /delhi/i })).toHaveFocus();

  await user.click(screen.getByRole('button', { name: /delhi/i }));
  const cityMenu = screen.getByRole('group', { name: /choose a city/i });
  expect(cityMenu).toHaveClass('is-open');
  await user.click(document.body);
  expect(screen.queryByRole('group', { name: /choose a city/i })).not.toBeInTheDocument();
  expect(cityMenu).not.toHaveClass('is-open');
  expect(cityMenu).toHaveAttribute('aria-hidden', 'true');
});
