import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useLang } from '../context/LanguageContext.jsx';
import { ErrorBox } from '../components/ui.jsx';
import IdScanReport from '../components/IdScanReport.jsx';

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not read the selected image'));
    reader.readAsDataURL(file);
  });
}

export default function AccountSettings() {
  const { user, setAdminApplicationStatus, logout } = useAuth();
  const { t } = useLang();
  const navigate = useNavigate();
  const { state } = useLocation();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [adminApplication, setAdminApplication] = useState(null);
  const [idImage, setIdImage] = useState(null);
  const [idPreview, setIdPreview] = useState('');
  const [authorityImage, setAuthorityImage] = useState(null);
  const [authorityPreview, setAuthorityPreview] = useState('');
  const [applicationError, setApplicationError] = useState('');
  const [applicationLoading, setApplicationLoading] = useState(false);

  const pickFile = (setter, previewSetter) => async (event) => {
    const file = event.target.files?.[0] || null;
    setter(file);
    if (!file) {
      previewSetter('');
      return;
    }
    try {
      previewSetter(await readAsDataUrl(file));
    } catch {
      previewSetter('');
    }
  };

  useEffect(() => {
    if (user.role === 'admin') return;
    api.adminApplication.mine()
      .then(({ application }) => {
        setAdminApplication(application);
        setAdminApplicationStatus(application?.status || null);
      })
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
      setAdminApplicationStatus(application.application?.status || null);
      setIdImage(null);
      setIdPreview('');
      setAuthorityImage(null);
      setAuthorityPreview('');
    } catch (err) {
      setApplicationError(err.message);
    } finally {
      setApplicationLoading(false);
    }
  };

  const canApply = user.role !== 'admin';

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <h1 className="text-2xl font-bold">{t('account')}</h1>
      {state?.message && (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">{state.message}</p>
      )}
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
          {adminApplication?.status === 'pending' && (
            <div className="space-y-3">
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 space-y-1">
                <p className="font-semibold">Administrator access is not active yet — pending review.</p>
                <p>Your account stays in standard mode until a platform owner reviews your uploaded ID card at <code>/admin/applications</code>, assigns your college, and approves the request.</p>
              </div>
              <IdScanReport report={adminApplication.scan_report} />
            </div>
          )}
          {adminApplication?.status === 'approved' && (
            <div className="space-y-3">
              <p className="text-sm text-emerald-800">{t('adminApplicationApproved')} <Link to="/admin/login" className="font-semibold underline">{t('administratorSignIn')}</Link></p>
              <IdScanReport report={adminApplication.scan_report} />
            </div>
          )}
          {adminApplication?.status === 'rejected' && (
            <div className="space-y-3">
              <p className="text-sm text-red-700">{adminApplication.review_note || t('adminApplicationRejected')}</p>
              <IdScanReport report={adminApplication.scan_report} />
            </div>
          )}
          {(!adminApplication || adminApplication.status === 'rejected') && (
            <>
              <p className="text-sm text-slate-600">
                Upload your college ID card to scan and verify your administrator request. Your encrypted card and scan report are sent to the platform owner for final confirmation.
              </p>
              <form onSubmit={submitAdminApplication} className="space-y-3">
                <div>
                  <label className="label" htmlFor="admin-id-image">{t('idCardImage')}</label>
                  <input id="admin-id-image" type="file" accept="image/png,image/jpeg,image/webp" required
                    className="input" onChange={pickFile(setIdImage, setIdPreview)} />
                  {idPreview && (
                    <img src={idPreview} alt="Selected ID card preview"
                      className="mt-2 max-h-56 w-full rounded-lg border bg-white object-contain" />
                  )}
                </div>
                <div>
                  <label className="label" htmlFor="admin-authority-image">{t('authorityProofImage')}</label>
                  <input id="admin-authority-image" type="file" accept="image/png,image/jpeg,image/webp"
                    className="input" onChange={pickFile(setAuthorityImage, setAuthorityPreview)} />
                  {authorityPreview && (
                    <img src={authorityPreview} alt="Selected authority proof preview"
                      className="mt-2 max-h-40 w-full rounded-lg border bg-white object-contain" />
                  )}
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
