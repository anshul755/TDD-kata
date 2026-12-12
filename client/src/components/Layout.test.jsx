import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { Layout } from './Layout.jsx';
import { AuthProvider } from '../features/auth/AuthContext.jsx';

describe('Layout', () => {
  it('renders the Event Ticket brand', () => {
    render(
      <MemoryRouter>
        <AuthProvider><Layout><p>Content</p></Layout></AuthProvider>
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: /event ticket/i })).toBeInTheDocument();
  });
});
