import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AppRoutes } from './AppRoutes.jsx';
import { AuthProvider } from '../features/auth/AuthContext.jsx';

describe('AppRoutes', () => {
  it('renders NotFound for an unknown path', () => {
    render(
      <MemoryRouter initialEntries={['/missing-page']}>
        <AuthProvider><AppRoutes /></AuthProvider>
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: /page not found/i })).toBeInTheDocument();
  });
});
