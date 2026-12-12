import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, get, setTokenGetter } from './http.js';

describe('HTTP API client', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setTokenGetter(() => undefined);
  });

  it('throws ApiError with the response error code', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      json: async () => ({ code: 'EVENT_NOT_FOUND', message: 'Missing', requestId: 'req-1' }),
    }));

    await expect(get('/events/missing')).rejects.toMatchObject({
      name: 'ApiError',
      status: 404,
      code: 'EVENT_NOT_FOUND',
      message: 'Missing',
      requestId: 'req-1',
    });
    expect(ApiError).toBeDefined();
  });
});
