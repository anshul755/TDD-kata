import { post } from '../../api/http.js';

export const loginRequest = (credentials) => post('/api/auth/login', credentials);
export const registerRequest = (details) => post('/api/auth/register', details);
export const changePasswordRequest = (details) => post('/api/auth/change-password', details);
