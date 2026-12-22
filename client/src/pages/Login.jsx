import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useLang } from '../context/LanguageContext.jsx';
import { ErrorBox } from '../components/ui.jsx';
import LanguageToggle from '../components/LanguageToggle.jsx';
import CollegeSelect from '../components/CollegeSelect.jsx';

export default function Login() {
  const { login } = useAuth();
  const { t, setLang } = useLang();
  const navigate = useNavigate();
  const { state } = useLocation();
  const [email, setEmail] = useState(state?.email || '');
  const [password, setPassword] = useState('');
  const [collegeId, setCollegeId] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const done = (user) => {
    setLang(user.language || 'en');
    if (user._adminApplicationStatus === 'pending') {
      navigate('/account', { replace: true });
      return;
    }
    navigate(`/${user.role}`);
  };

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setLoading(true);
    try { done(await login(email, password, collegeId)); }
    catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-indigo-50 px-4">
      <div className="w-full max-w-md space-y-4">
        <div className="flex items-center justify-between">
          <Link to="/" className="text-xl font-bold text-indigo-600">🎓 {t('appName')}</Link>
          <LanguageToggle />
        </div>

        <form onSubmit={submit} className="card space-y-4">
          <h1 className="text-xl font-bold">{t('login')}</h1>
          {state?.message && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{state.message}</p>}
          <div><label className="label">{t('email')}</label><input type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <CollegeSelect id="login-college" label="College (optional)" value={collegeId} onChange={setCollegeId} />
          <div>
            <label className="label">{t('password')}</label>
            <div className="relative">
              <input type={showPassword ? 'text' : 'password'} required className="input pr-20" value={password} onChange={(e) => setPassword(e.target.value)} />
              <button type="button" className="absolute inset-y-0 right-3 text-sm font-medium text-indigo-700"
                onClick={() => setShowPassword((shown) => !shown)}>{showPassword ? t('hide') : t('show')}</button>
            </div>
            <Link to="/forgot-password" className="mt-2 inline-block text-sm font-semibold text-indigo-600">{t('forgotPassword')}</Link>
          </div>
          <ErrorBox message={error} />
          <button className="btn btn-primary w-full" disabled={loading}>{loading ? t('loading') : t('login')}</button>
          <p className="text-center text-sm text-slate-500">{t('noAccount')} <Link to="/register" className="font-semibold text-indigo-600">{t('register')}</Link></p>
          <p className="text-center text-sm"><Link to="/admin/login" className="font-semibold text-indigo-600">{t('administratorSignIn')}</Link></p>
        </form>

      </div>
    </div>
  );
}
