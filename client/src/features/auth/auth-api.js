import { post } from '../../api/http.js';

function browserSession(action, body = {}, signal) {
  return post('/api/auth/login', body, {
    credentials: 'include',
    headers: { 'X-Browser-Session': action },
    signal,
  });
}

export const loginRequest = (credentials) => browserSession('start', credentials);
export const restoreSession = (signal) => browserSession('restore', {}, signal);
export const logoutRequest = () => browserSession('logout');
export const registerRequest = (details) => post('/api/auth/register', details);
export const changePasswordRequest = (details) => post('/api/auth/change-password', details);
