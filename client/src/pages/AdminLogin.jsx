import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useLang } from '../context/LanguageContext.jsx';
import { ErrorBox } from '../components/ui.jsx';
import LanguageToggle from '../components/LanguageToggle.jsx';
import CollegeSelect from '../components/CollegeSelect.jsx';

export default function AdminLogin() {
  const { adminLogin } = useAuth();
  const { t, setLang } = useLang();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [collegeId, setCollegeId] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await adminLogin(email, password, collegeId);
      setLang(user.language || 'en');
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-indigo-50 px-4">
      <div className="w-full max-w-md space-y-4">
        <div className="flex items-center justify-between">
          <Link to="/" className="text-xl font-bold text-indigo-600">🎓 {t('appName')}</Link>
          <LanguageToggle />
        </div>
        <form onSubmit={submit} className="card space-y-4">
          <h1 className="text-xl font-bold">{t('administratorLoginTitle')}</h1>
          <div>
            <label className="label" htmlFor="admin-login-email">{t('email')}</label>
            <input id="admin-login-email" type="email" autoComplete="username" required className="input"
              value={email} onChange={(event) => setEmail(event.target.value)} />
          </div>
          <CollegeSelect
            id="admin-login-college"
            label="College (optional)"
            emptyOptionLabel="Platform owner / All colleges"
            value={collegeId}
            onChange={setCollegeId}
          />
          <div>
            <label className="label" htmlFor="admin-login-password">{t('password')}</label>
            <input id="admin-login-password" type="password" autoComplete="current-password" required className="input"
              value={password} onChange={(event) => setPassword(event.target.value)} />
          </div>
          <ErrorBox message={error} />
          <button type="submit" className="btn btn-primary w-full" disabled={loading}>
            {loading ? t('loading') : t('login')}
          </button>
          <p className="text-center text-sm text-slate-500">
            <Link to="/login" className="font-semibold text-indigo-600">{t('backToLogin')}</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
