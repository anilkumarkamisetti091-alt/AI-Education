import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { ErrorBox, Spinner } from '../../components/ui.jsx';
import IdScanReport from '../../components/IdScanReport.jsx';
import { useLang } from '../../context/LanguageContext.jsx';

export default function AdminApplications() {
  const { t } = useLang();
  const [applications, setApplications] = useState([]);
  const [colleges, setColleges] = useState([]);
  const [selectedColleges, setSelectedColleges] = useState({});
  const [reviewNotes, setReviewNotes] = useState({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');

  const load = async () => {
    setError('');
    setLoading(true);
    try {
      const [{ applications: pending }, { colleges: availableColleges }] = await Promise.all([
        api.admin.applications(),
        api.admin.colleges(),
      ]);
      const withImages = await Promise.all(pending.map(async (application) => {
        try {
          return { ...application, images: await api.admin.applicationImages(application.id) };
        } catch (err) {
          return { ...application, imageError: err.message };
        }
      }));
      setApplications(withImages);
      setColleges(availableColleges || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const review = async (application, decision) => {
    setError('');
    const assignCollegeId = application.college_id || selectedColleges[application.id] || '';
    if (decision === 'approve' && !assignCollegeId) {
      setError('Select a college to assign before approving this administrator application.');
      return;
    }
    setBusyId(application.id);
    try {
      await api.admin.reviewApplication(application.id, {
        decision,
        review_note: reviewNotes[application.id] || '',
        ...(assignCollegeId ? { college_id: assignCollegeId } : {}),
      });
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId('');
    }
  };

  if (loading) return <Spinner />;
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">{t('applicationReview')}</h1>
      <ErrorBox message={error} onRetry={load} />
      <p className="card text-sm text-slate-600">{t('adminApplicationHelp')}</p>
      {applications.length === 0 && <p className="card text-sm text-slate-500">{t('noApplications')}</p>}
      {applications.map((application) => (
        <section key={application.id} className="card space-y-4">
          <div>
            <h2 className="font-bold">{application.name}</h2>
            <p className="text-sm text-slate-600">{application.email}</p>
            <p className="text-sm text-slate-600">
              {t('college')}: {application.college_name || 'Not assigned yet'}
            </p>
          </div>
          <IdScanReport report={application.scan_report} />
          {!application.college_id && (
            <div>
              <label className="label" htmlFor={`assign-college-${application.id}`}>Assign college (required to approve)</label>
              <select id={`assign-college-${application.id}`} className="input"
                value={selectedColleges[application.id] || ''}
                onChange={(event) => setSelectedColleges((current) => ({ ...current, [application.id]: event.target.value }))}>
                <option value="">Choose a college...</option>
                {colleges.map((college) => (
                  <option key={college.id} value={college.id}>{college.name} ({college.email_domain})</option>
                ))}
              </select>
            </div>
          )}
          {application.imageError && <ErrorBox message={application.imageError} />}
          {application.images && (
            <div className="grid gap-4 md:grid-cols-2">
              <figure>
                <figcaption className="mb-2 text-sm font-semibold">{t('idCardImage')}</figcaption>
                <img src={application.images.id_image} alt={t('idCardImage')} className="max-h-80 rounded-lg border object-contain" />
              </figure>
              {application.images.authority_image && (
                <figure>
                  <figcaption className="mb-2 text-sm font-semibold">{t('authorityProofImage')}</figcaption>
                  <img src={application.images.authority_image} alt={t('authorityProofImage')} className="max-h-80 rounded-lg border object-contain" />
                </figure>
              )}
            </div>
          )}
          <div>
            <label className="label" htmlFor={`review-note-${application.id}`}>{t('reviewNote')}</label>
            <textarea id={`review-note-${application.id}`} maxLength={500} className="input min-h-20"
              value={reviewNotes[application.id] || ''}
              onChange={(event) => setReviewNotes((current) => ({ ...current, [application.id]: event.target.value }))} />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" disabled={!!busyId || !application.images}
              onClick={() => review(application, 'approve')}>
              {busyId === application.id ? t('loading') : t('approveApplication')}
            </button>
            <button type="button" className="btn btn-secondary" disabled={!!busyId || !application.images}
              onClick={() => review(application, 'reject')}>
              {busyId === application.id ? t('loading') : t('rejectApplication')}
            </button>
          </div>
        </section>
      ))}
    </div>
  );
}
