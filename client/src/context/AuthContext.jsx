import { createContext, useContext, useState } from 'react';
import { api, getSession } from '../api/client.js';

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(getSession);

  const save = (s) => {
    setSession(s);
    if (s) localStorage.setItem('ec_session', JSON.stringify(s));
    else localStorage.removeItem('ec_session');
  };

  const login = async (email, password) => {
    const { token, user } = await api.auth.login({ email, password });
    save({ token, user });
    return user;
  };
  const adminLogin = async (email, password) => {
    const { token, user } = await api.auth.adminLogin({ email, password });
    save({ token, user });
    return user;
  };
  const register = async (form) => {
    const { token, user } = await api.auth.register(form);
    save({ token, user });
    return user;
  };
  const logout = () => save(null);

  return (
    <AuthCtx.Provider value={{ user: session?.user || null, login, adminLogin, register, logout }}>
      {children}
    </AuthCtx.Provider>
  );
}
