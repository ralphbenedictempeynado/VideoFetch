import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import * as authApi from '../services/auth.js';
import { getToken, setToken, toApiError } from '../services/api.js';

// eslint-disable-next-line react-refresh/only-export-components
export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [state, setState] = useState({ user: null, tiktok: null, loading: Boolean(getToken()) });

  const refresh = useCallback(async () => {
    if (!getToken()) {
      setState({ user: null, tiktok: null, loading: false });
      return;
    }
    try {
      const { user, tiktok } = await authApi.getProfile();
      setState({ user, tiktok, loading: false });
    } catch (err) {
      if (toApiError(err).status === 401) setToken(null);
      setState({ user: null, tiktok: null, loading: false });
    }
  }, []);

  // Load the profile once on startup when a token exists (initial state already covers "no token").
  useEffect(() => {
    if (getToken()) refresh();
  }, [refresh]);

  const signIn = useCallback(
    async (mode, email, password) => {
      const fn = mode === 'register' ? authApi.register : authApi.login;
      const { token } = await fn(email, password);
      setToken(token);
      await refresh();
    },
    [refresh],
  );

  const signOut = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Token may already be invalid; clear locally regardless.
    }
    setToken(null);
    setState({ user: null, tiktok: null, loading: false });
  }, []);

  const value = useMemo(() => ({ ...state, refresh, signIn, signOut }), [state, refresh, signIn, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
