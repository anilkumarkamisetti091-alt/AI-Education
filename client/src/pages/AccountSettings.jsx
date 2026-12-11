import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useLang } from '../context/LanguageContext.jsx';
import { ErrorBox } from '../components/ui.jsx';

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not read the selected image'));
    reader.readAsDataURL(file);
  });
}

export default function AccountSettings() {
  const { user, logout } = useAuth();
  const { t } = useLang();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [adminApplication, setAdminApplication] = useState(null);
  const [idImage, setIdImage] = useState(null);
  const [authorityImage, setAuthorityImage] = useState(null);
  const [applicationError, setApplicationError] = useState('');
  const [applicationLoading, setApplicationLoading] = useState(false);

  useEffect(() => {
    if (user.role === 'admin') return;
    api.adminApplication.mine()
      .then(({ application }) => setAdminApplication(application))
      .catch((err) => setApplicationError(err.message));
  }, [user.role]);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      await api.auth.deleteAccount(password);
      logout();
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const submitAdminApplication = async (event) => {
    event.preventDefault();
    setApplicationError('');
    if (!idImage) {
      setApplicationError('Choose a college ID image');
      return;
    }
    if (idImage.size > 2 * 1024 * 1024 || authorityImage?.size > 2 * 1024 * 1024) {
      setApplicationError('Each image must be no larger than 2 MB');
      return;
    }
    setApplicationLoading(true);
    try {
      const application = await api.adminApplication.submit({
        id_image: await readAsDataUrl(idImage),
        authority_image: authorityImage ? await readAsDataUrl(authorityImage) : null,
      });
      setAdminApplication(application.application);
      setIdImage(null);
      setAuthorityImage(null);
    } catch (err) {
      setApplicationError(err.message);
    } finally {
      setApplicationLoading(false);
    }
  };

  const canApply = user.role !== 'admin' && user.college_id;

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <h1 className="text-2xl font-bold">{t('account')}</h1>
      {user.role === 'professor' && !user.verified && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{t('professorPending')}</p>
      )}
      <section className="card space-y-2">
        <p><span className="font-semibold">{t('name')}:</span> {user.name}</p>
        <p><span className="font-semibold">{t('email')}:</span> {user.email}</p>
        <p><span className="font-semibold">{t('role')}:</span> {t(user.role)}</p>
      </section>
      {canApply && (
        <section className="card space-y-3">
          <h2 className="text-lg font-bold">{t('adminApplication')}</h2>
          {adminApplication?.status === 'pending' && <p className="text-sm text-amber-800">{t('adminApplicationPending')}</p>}
          {adminApplication?.status === 'approved' && (
            <p className="text-sm text-emerald-800">{t('adminApplicationApproved')} <Link to="/admin/login" className="font-semibold underline">{t('administratorSignIn')}</Link></p>
          )}
          {adminApplication?.status === 'rejected' && (
            <p className="text-sm text-red-700">{adminApplication.review_note || t('adminApplicationRejected')}</p>
          )}
          {(!adminApplication || adminApplication.status === 'rejected') && (
            <>
              <p className="text-sm text-slate-600">{t('adminApplicationHelp')}</p>
              <form onSubmit={submitAdminApplication} className="space-y-3">
                <div>
                  <label className="label" htmlFor="admin-id-image">{t('idCardImage')}</label>
                  <input id="admin-id-image" type="file" accept="image/png,image/jpeg,image/webp" required
                    className="input" onChange={(event) => setIdImage(event.target.files?.[0] || null)} />
                </div>
                <div>
                  <label className="label" htmlFor="admin-authority-image">{t('authorityProofImage')}</label>
                  <input id="admin-authority-image" type="file" accept="image/png,image/jpeg,image/webp"
                    className="input" onChange={(event) => setAuthorityImage(event.target.files?.[0] || null)} />
                </div>
                <ErrorBox message={applicationError} />
                <button type="submit" className="btn btn-primary" disabled={applicationLoading}>
                  {applicationLoading ? t('loading') : t('submitAdminApplication')}
                </button>
              </form>
            </>
          )}
          {applicationError && (adminApplication?.status === 'pending' || adminApplication?.status === 'approved') &&
            <ErrorBox message={applicationError} />}
        </section>
      )}
      <form onSubmit={submit} className="card space-y-4 border-red-200">
        <h2 className="text-lg font-bold text-red-700">{t('deleteAccount')}</h2>
        <p className="text-sm text-slate-600">{t('deleteAccountWarning')}</p>
        <div>
          <label className="label" htmlFor="delete-password">{t('password')}</label>
          <input id="delete-password" type="password" autoComplete="current-password" required className="input"
            value={password} onChange={(event) => setPassword(event.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="delete-confirmation">{t('typeDelete')}</label>
          <input id="delete-confirmation" required className="input" value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)} />
        </div>
        <ErrorBox message={error} />
        <button type="submit" className="btn w-full bg-red-600 text-white hover:bg-red-700"
          disabled={loading || confirmation !== 'DELETE'}>
          {loading ? t('loading') : t('deleteAccount')}
        </button>
      </form>
    </div>
  );
}
