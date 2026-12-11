import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { useLang } from '../context/LanguageContext.jsx';
import { ErrorBox, Spinner } from '../components/ui.jsx';
import { api } from '../api/client.js';

const STATUSES = ['open', 'in_review', 'resolved'];

export default function SafetyReportQueue() {
  const { user } = useAuth();
  const { t } = useLang();
  const [reports, setReports] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => setReports((await api.safetyReports.inbox()).reports);

  useEffect(() => {
    load().catch((err) => setError(err.message)).finally(() => setLoading(false));
  }, []);

  const updateStatus = async (id, status) => {
    setError('');
    try {
      await api.safetyReports.updateStatus(id, status);
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) return <Spinner />;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t('safetyInbox')}</h1>
      <p className="text-sm text-slate-600">{t('safetyReviewNote')}</p>
      <ErrorBox message={error} />
      {reports.length === 0 ? <div className="card text-sm text-slate-500">{t('noReports')}</div> : reports.map((report) => (
        <article className="card space-y-3" key={report.id}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-bold">{t(report.category)} · {report.class_title || t('adminOnly')}</h2>
              <p className="text-xs text-slate-500">
                {user.role === 'admin' && report.reporter_name ? `${t('reportedBy')}: ${report.reporter_name} · ` : ''}
                {new Date(report.created_at).toLocaleString()}
              </p>
            </div>
            <label className="text-sm">{t('status')}
              <select className="input mt-1" value={report.status} onChange={(e) => updateStatus(report.id, e.target.value)}>
                {STATUSES.map((status) => <option key={status} value={status}>{t(status)}</option>)}
              </select>
            </label>
          </div>
          <p className="whitespace-pre-wrap text-sm">{report.details}</p>
        </article>
      ))}
    </div>
  );
}
