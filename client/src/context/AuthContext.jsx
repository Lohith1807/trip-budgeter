import { createContext, useContext, useEffect, useState } from 'react';
import { authApi } from '../api/endpoints';
import { invalidateApiCache } from '../api/cache';
import { TOKEN_KEY } from '../api/client';

const AuthContext = createContext(null);

function decodeJwtUserClaims(token) {
  if (!token || typeof token !== 'string') return null;
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const pad = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const json = decodeURIComponent(
      Array.from(atob(pad), (c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`).join('')
    );
    const payload = JSON.parse(json);
    if (!payload?.sub || (payload.exp && payload.exp * 1000 <= Date.now())) {
      return null;
    }
    return {
      id: String(payload.sub),
      name: payload.name || '',
      email: payload.email || '',
      phone: payload.phone || '',
    };
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const initialToken = localStorage.getItem(TOKEN_KEY);
  const optimisticUser = initialToken ? decodeJwtUserClaims(initialToken) : null;
  const [user, setUser] = useState(optimisticUser);
  const [token, setToken] = useState(initialToken);
  const [loading, setLoading] = useState(Boolean(initialToken) && !optimisticUser);

  useEffect(() => {
    let active = true;
    let timer = null;
    async function hydrate() {
      if (!token) {
        setUser(null);
        setLoading(false);
        return;
      }
      try {
        const me = await authApi.me();
        if (active) setUser(me);
      } catch {
        localStorage.removeItem(TOKEN_KEY);
        invalidateApiCache();
        if (active) {
          setToken(null);
          setUser(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    if (optimisticUser) {
      // Defer background profile refresh so the initial page data request executes first without contention
      timer = setTimeout(hydrate, 1500);
    } else {
      hydrate();
    }
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [token]);

  const setSession = ({ token: nextToken, user: nextUser }) => {
    invalidateApiCache();
    localStorage.setItem(TOKEN_KEY, nextToken);
    setToken(nextToken);
    setUser(nextUser);
  };

  const login = async (credentials) => {
    const data = await authApi.login(credentials);
    setSession(data);
    return data.user;
  };

  const register = async (payload) => {
    const data = await authApi.register(payload);
    setSession(data);
    return data.user;
  };

  const logout = () => {
    // Client-side logout for stateless JWT auth (no server-side session/deny-list)
    localStorage.removeItem(TOKEN_KEY);
    invalidateApiCache();
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, logout, setUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
