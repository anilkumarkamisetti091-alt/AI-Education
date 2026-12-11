import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { useLang } from '../context/LanguageContext.jsx';
import { ErrorBox } from '../components/ui.jsx';
import LanguageToggle from '../components/LanguageToggle.jsx';

export default function ForgotPassword() {
  const { t } = useLang();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [codeRequested, setCodeRequested] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const requestCode = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      const result = await api.auth.requestPasswordReset(email.trim().toLowerCase());
      setCodeRequested(true);
      setMessage(result.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const resetPassword = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      const result = await api.auth.confirmPasswordReset({
        email: email.trim().toLowerCase(),
        code: code.trim(),
        password,
      });
      navigate('/login', { replace: true, state: { message: result.message } });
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
        <form onSubmit={codeRequested ? resetPassword : requestCode} className="card space-y-4">
          <h1 className="text-xl font-bold">{t('forgotPassword')}</h1>
          <div>
            <label className="label" htmlFor="reset-email">{t('email')}</label>
            <input id="reset-email" type="email" autoComplete="email" required className="input"
              value={email} onChange={(event) => setEmail(event.target.value)} />
          </div>
          {codeRequested && (
            <>
              <div>
                <label className="label" htmlFor="reset-code">{t('verificationCode')}</label>
                <input id="reset-code" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
                  pattern="[0-9]{6}" required className="input" value={code}
                  onChange={(event) => setCode(event.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="new-password">{t('newPassword')}</label>
                <div className="relative">
                  <input id="new-password" type={showPassword ? 'text' : 'password'} minLength={8}
                    autoComplete="new-password" required className="input pr-20" value={password}
                    onChange={(event) => setPassword(event.target.value)} />
                  <button type="button" className="absolute inset-y-0 right-3 text-sm font-medium text-indigo-700"
                    onClick={() => setShowPassword((shown) => !shown)}>{showPassword ? t('hide') : t('show')}</button>
                </div>
              </div>
            </>
          )}
          {message && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
          <ErrorBox message={error} />
          <button type="submit" className="btn btn-primary w-full" disabled={loading}>
            {loading ? t('loading') : codeRequested ? t('changePassword') : t('sendResetCode')}
          </button>
          {codeRequested && (
            <button type="button" className="w-full text-sm font-semibold text-indigo-600" disabled={loading} onClick={requestCode}>
              {t('resendCode')}
            </button>
          )}
          <p className="text-center text-sm text-slate-500"><Link to="/login" className="font-semibold text-indigo-600">{t('backToLogin')}</Link></p>
        </form>
      </div>
    </div>
  );
}
