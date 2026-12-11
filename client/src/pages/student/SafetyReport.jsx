import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { ErrorBox, Spinner } from '../../components/ui.jsx';
import { useLang } from '../../context/LanguageContext.jsx';

const CATEGORIES = ['bullying', 'harassment', 'unsafe_behavior', 'accessibility', 'other'];

export default function SafetyReport() {
  const { t } = useLang();
  const [classes, setClasses] = useState([]);
  const [reports, setReports] = useState([]);
  const [form, setForm] = useState({ class_id: '', category: '', details: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const [classResult, reportResult] = await Promise.all([api.classes.list(), api.safetyReports.mine()]);
    setClasses(classResult.classes);
    setReports(reportResult.reports);
  };

  useEffect(() => {
    load().catch((err) => setError(err.message)).finally(() => setLoading(false));
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.safetyReports.create(form);
      setForm({ class_id: '', category: '', details: '' });
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Spinner />;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t('safetyReports')}</h1>
      <ErrorBox message={error} />
      <div className="card space-y-2 border-l-4 border-amber-500">
        <p className="font-semibold">{t('safetyUrgentTitle')}</p>
        <p className="text-sm">{t('safetyUrgentHelp')}</p>
      </div>
      <form onSubmit={submit} className="card space-y-3">
        <p className="text-sm text-slate-600">{t('safetyPrivacy')}</p>
        <label className="block text-sm">{t('reportClass')}
          <select className="input mt-1" value={form.class_id} onChange={(e) => setForm({ ...form, class_id: e.target.value })}>
            <option value="">{t('adminOnly')}</option>
            {classes.map((cls) => <option key={cls.id} value={cls.id}>{cls.title}</option>)}
          </select>
        </label>
        <label className="block text-sm">{t('reportCategory')}
          <select className="input mt-1" required value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            <option value="" disabled>{t('chooseCategory')}</option>
            {CATEGORIES.map((category) => <option key={category} value={category}>{t(category)}</option>)}
          </select>
        </label>
        <label className="block text-sm">{t('reportDetails')}
          <textarea className="input mt-1 min-h-32" required minLength={10} maxLength={5000} value={form.details}
            onChange={(e) => setForm({ ...form, details: e.target.value })} />
        </label>
        <p className="text-xs text-slate-500">{t('reportIdentityNote')}</p>
        <button className="btn btn-primary" disabled={saving}>{t('sendReport')}</button>
      </form>

      <section className="card space-y-3">
        <h2 className="font-bold">{t('myReports')}</h2>
        {reports.length === 0 ? <p className="text-sm text-slate-500">{t('noReports')}</p> : (
          <ul className="space-y-2">{reports.map((report) => (
            <li key={report.id} className="rounded-lg bg-slate-50 p-3">
              <p className="font-medium">{t(report.category)} · {t(report.status)}</p>
              <p className="text-xs text-slate-500">{report.class_title || t('adminOnly')} · {new Date(report.created_at).toLocaleString()}</p>
              <p className="mt-2 whitespace-pre-wrap text-sm">{report.details}</p>
            </li>
          ))}</ul>
        )}
      </section>
    </div>
  );
}
