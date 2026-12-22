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

  const login = async (email, password, college_id) => {
    const { token, user, admin_application_status } = await api.auth.login({
      email,
      password,
      ...(college_id ? { college_id } : {}),
    });
    save({ token, user, adminApplicationStatus: admin_application_status || null });
    return { ...user, _adminApplicationStatus: admin_application_status || null };
  };
  const adminLogin = async (email, password, college_id) => {
    const { token, user } = await api.auth.adminLogin({
      email,
      password,
      ...(college_id ? { college_id } : {}),
    });
    save({ token, user, adminApplicationStatus: null });
    return user;
  };
  const register = async (form, { autoSignIn = true } = {}) => {
    const { token, user, admin_application } = await api.auth.register(form);
    const status = admin_application?.status || null;
    if (autoSignIn) save({ token, user, adminApplicationStatus: status });
    return user;
  };
  const setAdminApplicationStatus = (status) => {
    if (!session) return;
    save({ ...session, adminApplicationStatus: status || null });
  };
  const logout = () => save(null);

  return (
    <AuthCtx.Provider value={{
      user: session?.user || null,
      adminApplicationStatus: session?.adminApplicationStatus || null,
      setAdminApplicationStatus,
      login,
      adminLogin,
      register,
      logout,
    }}>
      {children}
    </AuthCtx.Provider>
  );
}
