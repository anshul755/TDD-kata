import { afterEach, it, expect, vi } from 'vitest';
import { loginRequest, restoreSession, logoutRequest } from '../auth-api.js';

afterEach(() => vi.unstubAllGlobals());

it('keeps cookies same-site on the alternate local loopback address', async () => {
  const fetch = vi.fn().mockResolvedValue({ status: 204 });
  vi.stubGlobal('fetch', fetch);
  vi.stubGlobal('location', new URL('http://127.0.0.1:5173'));
  await restoreSession();
  expect(fetch.mock.calls[0][0].hostname).toBe('127.0.0.1');
});

it('uses credentialed JSON browser commands for login, refresh and logout', async () => {
  const fetch = vi.fn().mockResolvedValue({ status: 204 });
  vi.stubGlobal('fetch', fetch);
  const credentials = { email: 'user@example.test', password: 'test' };
  await loginRequest(credentials);
  await restoreSession();
  await logoutRequest();
  for (const [index, action] of ['start', 'restore', 'logout'].entries()) {
    const [url, options] = fetch.mock.calls[index];
    expect(url.pathname).toBe('/api/auth/login');
    expect(options.credentials).toBe('include');
    expect(options.headers.get('X-Browser-Session')).toBe(action);
    expect(JSON.parse(options.body)).toEqual(index === 0 ? credentials : {});
  }
});
