import { useCallback, useEffect, useMemo, useState } from 'react';
import { TOKEN_KEY, UNAUTHORIZED_EVENT } from '../api/client';
import { authApi } from '../api/resources';
import { AuthContext } from './contexts';

/**
 * Holds the logged-in user. On page load, a saved token is checked with GET /auth/me;
 * if the API rejects it (expired, user deactivated) the user is logged out.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(() => Boolean(localStorage.getItem(TOKEN_KEY)));

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
  }, []);

  useEffect(() => {
    if (!localStorage.getItem(TOKEN_KEY)) return;
    authApi
      .me()
      .then(setUser)
      .catch(() => localStorage.removeItem(TOKEN_KEY))
      .finally(() => setChecking(false));
  }, []);

  // Any 401 from the API (see api/client.js) ends the session.
  useEffect(() => {
    window.addEventListener(UNAUTHORIZED_EVENT, logout);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, logout);
  }, [logout]);

  const login = useCallback(async (email, password) => {
    const { token, user: loggedIn } = await authApi.login(email, password);
    localStorage.setItem(TOKEN_KEY, token);
    setUser(loggedIn);
    return loggedIn;
  }, []);

  const value = useMemo(
    () => ({ user, checking, login, logout, isAdmin: user?.role === 'admin' }),
    [user, checking, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
