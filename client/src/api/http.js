const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';
let tokenGetter = () => undefined;
let unauthorizedHandler = () => undefined;

export class ApiError extends Error {
  constructor({ status, code, message, requestId, details }) {
    super(message || 'The request could not be completed.');
    this.name = 'ApiError';
    this.status = status;
    this.code = code || 'API_ERROR';
    this.requestId = requestId;
    this.details = details;
  }
}

export function setTokenGetter(getter) {
  tokenGetter = typeof getter === 'function' ? getter : () => undefined;
}

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = typeof handler === 'function' ? handler : () => undefined;
}

export async function request(path, options = {}) {
  const headers = new Headers(options.headers || {});
  headers.set('Accept', 'application/json');

  if (options.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const token = tokenGetter();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const url = new URL(path, API_URL);
  // Loopback aliases are separate cookie sites. Match the local SPA host.
  const loopback = ['localhost', '127.0.0.1'];
  if (loopback.includes(url.hostname) && loopback.includes(location.hostname)) {
    url.hostname = location.hostname;
  }
  const response = await fetch(url, {
    ...options,
    headers,
    body:
      options.body === undefined || typeof options.body === 'string'
        ? options.body
        : JSON.stringify(options.body),
  });

  if (response.status === 204) return undefined;

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && token) unauthorizedHandler();
    throw new ApiError({
      status: response.status,
      code: payload.code,
      message: payload.message,
      requestId: payload.requestId,
      details: payload.details,
    });
  }

  return payload;
}

export const get = (path, options) => request(path, { ...options, method: 'GET' });
export const post = (path, body, options) => request(path, { ...options, method: 'POST', body });
export const put = (path, body, options) => request(path, { ...options, method: 'PUT', body });
export const del = (path, options) => request(path, { ...options, method: 'DELETE' });
