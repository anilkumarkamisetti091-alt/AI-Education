import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useLang, LANGS } from '../context/LanguageContext.jsx';
import { ErrorBox } from '../components/ui.jsx';

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not read the selected image'));
    reader.readAsDataURL(file);
  });
}

export default function Register() {
  const { user, register } = useAuth();
  const { t, lang, setLang } = useLang();
  const navigate = useNavigate();
  const { state } = useLocation();
  const allowAdminRegistration = import.meta.env.VITE_PUBLIC_ADMIN_REGISTRATION === '1';
  const prefilledRole = ['student', 'professor', 'parent', ...(allowAdminRegistration ? ['admin'] : [])].includes(state?.role) ? state.role : 'student';
  const [form, setForm] = useState({ name: '', email: state?.email || '', password: '', role: prefilledRole, language: lang });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [idImage, setIdImage] = useState(null);
  const [authorityImage, setAuthorityImage] = useState(null);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setSuccess('');
    setError('');
    if (form.password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }
    if (form.role === 'admin' && form.password.length < 12) {
      setError('Administrator password must be at least 12 characters');
      return;
    }
    if (form.role === 'admin' && !idImage) {
      setError('A college ID image is required');
      return;
    }
    if (form.role === 'admin' && (idImage.size > 2 * 1024 * 1024 || authorityImage?.size > 2 * 1024 * 1024)) {
      setError('Each image must be no larger than 2 MB');
      return;
    }
    setLoading(true);
    try {
      const registeredUser = await register({
        ...form,
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        id_image: form.role === 'admin' ? await readAsDataUrl(idImage) : undefined,
        authority_image: form.role === 'admin' && authorityImage ? await readAsDataUrl(authorityImage) : null,
      });
      if (form.role === 'admin') {
        setSuccess('Your administrator application was submitted. It will be reviewed by the platform owner.');
        navigate('/account', { replace: true });
        return;
      }
      if (registeredUser.role === 'professor' && !registeredUser.verified) {
        setSuccess(t('professorPending'));
        return;
      }
      setLang(registeredUser.language || form.language);
      navigate(`/${registeredUser.role}`);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-indigo-50 px-4">
      <form onSubmit={submit} className="card w-full max-w-md space-y-4">
        <Link to="/" className="text-xl font-bold text-indigo-600">🎓 {t('appName')}</Link>
        <h1 className="text-xl font-bold">{t('register')}</h1>
        <div><label className="label">{t('name')}</label><input required className="input" value={form.name} onChange={set('name')} /></div>
        <div><label className="label">{t('email')}</label><input type="email" maxLength={254} autoComplete="email" required className="input" value={form.email} onChange={set('email')} /></div>
        <div>
          <label className="label">{t('password')}</label>
          <div className="relative">
            <input type={showPassword ? 'text' : 'password'} required className="input pr-20" value={form.password} onChange={set('password')} />
            <button type="button" className="absolute inset-y-0 right-3 text-sm font-medium text-indigo-700"
              onClick={() => setShowPassword((shown) => !shown)}>{showPassword ? t('hide') : t('show')}</button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label">{t('role')}</label>
            <select className="input" value={form.role} onChange={set('role')}>
              {['student', 'professor', 'parent', ...(allowAdminRegistration ? ['admin'] : [])].map((r) => <option key={r} value={r}>{t(r)}</option>)}
            </select>
          </div>
          <div>
            <label className="label">{t('language')}</label>
            <select className="input" value={form.language} onChange={set('language')}>
              {LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
            </select>
          </div>
        </div>
        {form.role === 'admin' && (
          <div className="space-y-3 rounded-lg border border-indigo-100 bg-indigo-50 p-3">
            <p className="text-sm text-slate-700">
              Administrator accounts require approval. Your email domain must belong to a configured college.
            </p>
            <div>
              <label className="label" htmlFor="registration-admin-id">College ID image (required)</label>
              <input id="registration-admin-id" type="file" accept="image/png,image/jpeg,image/webp"
                required className="input" onChange={(event) => setIdImage(event.target.files?.[0] || null)} />
            </div>
            <div>
              <label className="label" htmlFor="registration-admin-authority">Authority proof (optional)</label>
              <input id="registration-admin-authority" type="file" accept="image/png,image/jpeg,image/webp"
                className="input" onChange={(event) => setAuthorityImage(event.target.files?.[0] || null)} />
            </div>
          </div>
        )}
        <ErrorBox message={error} />
        {success && (
          <div className="space-y-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
            <p>{success}</p>
            {user && <Link to="/account" className="font-semibold underline">{t('account')}</Link>}
          </div>
        )}
        <button className="btn btn-primary w-full" disabled={loading}>{loading ? t('loading') : t('register')}</button>
        <p className="text-center text-sm text-slate-500">{t('haveAccount')} <Link to="/login" className="font-semibold text-indigo-600">{t('login')}</Link></p>
      </form>
    </div>
  );
}
