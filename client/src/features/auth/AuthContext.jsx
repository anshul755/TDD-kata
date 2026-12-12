import PropTypes from 'prop-types';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { setTokenGetter, setUnauthorizedHandler } from '../../api/http.js';
import { changePasswordRequest, loginRequest, registerRequest } from './auth-api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState({ user: null, accessToken: null });
  const [sessionExpired, setSessionExpired] = useState(false);
  const sessionRef = useRef(session);
  const navigate = useNavigate();

  const updateSession = useCallback((next) => {
    sessionRef.current = next;
    setSession(next);
  }, []);

  useEffect(() => {
    setTokenGetter(() => sessionRef.current.accessToken);
    setUnauthorizedHandler(() => {
      if (!sessionRef.current.accessToken) return;
      updateSession({ user: null, accessToken: null });
      setSessionExpired(true);
      navigate('/login', { replace: true, state: { sessionExpired: true } });
    });
    return () => {
      setTokenGetter(undefined);
      setUnauthorizedHandler(undefined);
    };
  }, [navigate, updateSession]);

  const login = useCallback(async (credentials) => {
    const result = await loginRequest(credentials);
    updateSession({ user: result.user, accessToken: result.accessToken });
    setSessionExpired(false);
    return result.user;
  }, [updateSession]);

  const register = useCallback(async (details) => {
    await registerRequest(details);
    return login({ email: details.email, password: details.password });
  }, [login]);

  const logout = useCallback(() => {
    updateSession({ user: null, accessToken: null });
    setSessionExpired(false);
    navigate('/login', { replace: true });
  }, [navigate, updateSession]);

  const changePassword = useCallback(async (details) => {
    await changePasswordRequest(details);
    if (sessionRef.current.user) {
      updateSession({
        ...sessionRef.current,
        user: { ...sessionRef.current.user, mustChangePassword: false },
      });
    }
  }, [updateSession]);

  return (
    <AuthContext.Provider value={{ ...session, sessionExpired, isAuthenticated: Boolean(session.accessToken), login, register, logout, changePassword }}>
      {children}
    </AuthContext.Provider>
  );
}

AuthProvider.propTypes = { children: PropTypes.node.isRequired };

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
