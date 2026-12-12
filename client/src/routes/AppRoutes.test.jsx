import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AppRoutes } from './AppRoutes.jsx';

describe('AppRoutes', () => {
  it('renders NotFound for an unknown path', () => {
    render(<MemoryRouter initialEntries={['/missing-page']}><AppRoutes /></MemoryRouter>);
    expect(screen.getByRole('heading', { name: /page not found/i })).toBeInTheDocument();
  });
});
