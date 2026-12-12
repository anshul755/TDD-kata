import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Layout } from './Layout.jsx';

describe('Layout', () => {
  it('renders the Event Ticket brand', () => {
    render(<Layout><p>Content</p></Layout>);
    expect(screen.getByRole('link', { name: /event ticket/i })).toBeInTheDocument();
  });
});
