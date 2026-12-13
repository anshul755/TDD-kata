import PropTypes from 'prop-types';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { QueryClientContext } from '@tanstack/react-query';
import { setTokenGetter, setUnauthorizedHandler } from '../../api/http.js';
import {
  changePasswordRequest,
  loginRequest,
  registerRequest,
  restoreSession,
  logoutRequest,
} from './auth-api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState({ user: null, accessToken: null });
  const [sessionExpired, setSessionExpired] = useState(false);
  const [recovery, setRecovery] = useState('pending');
  const [logoutFailed, setLogoutFailed] = useState(false);
  const pending = useRef(null);
  const channel = useRef(null);
  const cache = useContext(QueryClientContext);
  const sessionRef = useRef(session);
  const navigate = useNavigate();

  const updateSession = useCallback(
    (next) => {
      pending.current?.abort();
      if (sessionRef.current.user?.id !== next.user?.id) cache?.clear();
      sessionRef.current = next;
      setSession(next);
      setRecovery('done');
      setLogoutFailed(false);
    },
    [cache],
  );

  const recover = useCallback(async () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setRecovery('pending');
    try {
      const result = await restoreSession(controller.signal);
      if (controller.signal.aborted) return;
      if (result) updateSession({ user: result.user, accessToken: result.accessToken });
      else setRecovery('done');
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error.status === 401) {
        setSessionExpired(true);
        setRecovery('done');
      } else setRecovery('failed');
    }
  }, [updateSession]);

  useEffect(() => {
    recover();
    return () => pending.current?.abort();
  }, [recover]);

  const clearSession = useCallback(() => {
    updateSession({ user: null, accessToken: null });
    setSessionExpired(false);
    navigate('/login', { replace: true });
  }, [navigate, updateSession]);

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const tabs = new BroadcastChannel('etb-session');
    channel.current = tabs;
    tabs.onmessage = ({ data }) => {
      if (data === 'logout') clearSession();
    };
    return () => {
      channel.current = null;
      tabs.close();
    };
  }, [clearSession]);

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

  const login = useCallback(
    async (credentials) => {
      pending.current?.abort();
      setRecovery('done');
      const result = await loginRequest(credentials);
      updateSession({ user: result.user, accessToken: result.accessToken });
      setSessionExpired(false);
      return result.user;
    },
    [updateSession],
  );

  const register = useCallback(
    async (details) => {
      await registerRequest(details);
      return login({ email: details.email, password: details.password });
    },
    [login],
  );

  const logout = useCallback(async () => {
    try {
      await logoutRequest();
    } catch {
      setLogoutFailed(true);
      return;
    }
    channel.current?.postMessage('logout');
    clearSession();
  }, [clearSession]);

  const changePassword = useCallback(
    async (details) => {
      const user = sessionRef.current.user;
      await changePasswordRequest(details);
      if (user && sessionRef.current.user === user) {
        // The password change revoked all existing sessions.
        channel.current?.postMessage('logout');
        try {
          await login({ email: user.email, password: details.newPassword });
        } catch {
          clearSession();
        }
      }
    },
    [clearSession, login],
  );

  return (
    <AuthContext.Provider
      value={{
        ...session,
        sessionExpired,
        recovery,
        recover,
        isAuthenticated: Boolean(session.accessToken),
        login,
        register,
        logout,
        changePassword,
      }}
    >
      {logoutFailed && <p role="alert">Logout failed. Check your connection and try again.</p>}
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
