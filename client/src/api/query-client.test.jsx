import PropTypes from 'prop-types';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { createQueryClient } from './query-client.js';

function Probe({ queryFn }) {
  const { data } = useQuery({ queryKey: ['probe'], queryFn });
  return <span>{data || 'loading'}</span>;
}

Probe.propTypes = {
  queryFn: PropTypes.func.isRequired,
};

describe('createQueryClient', () => {
  it('does not refetch active queries when switching back to the browser tab', async () => {
    const queryFn = vi.fn().mockResolvedValue('ready');
    const client = createQueryClient();

    render(
      <QueryClientProvider client={client}>
        <Probe queryFn={queryFn} />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('ready')).toBeInTheDocument();
    expect(queryFn).toHaveBeenCalledTimes(1);

    fireEvent(window, new Event('visibilitychange'));
    fireEvent(window, new Event('focus'));

    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(queryFn).toHaveBeenCalledTimes(1);
  });
});
