import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLang } from '../../context/LanguageContext.jsx';
import { Spinner, ErrorBox, StatCard, WeakAreaBars, AlertList } from '../../components/ui.jsx';
import LinkRequests from '../../components/LinkRequests.jsx';

export default function StudentDashboard() {
  const { user } = useAuth();
  const { t, lang } = useLang();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [report, setReport] = useState('');

  const load = () => { setError(''); api.insights.me().then(setData).catch((e) => setError(e.message)); };
  useEffect(load, []);

  const previewReport = async () => {
    try { setReport((await api.insights.reportPreview(lang)).report); } catch (e) { setError(e.message); }
  };

  if (error && !data) return <ErrorBox message={error} onRetry={load} />;
  if (!data) return <Spinner />;
  const p = data.progress;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t('welcome')}, {user.name} 👋</h1>

      <LinkRequests />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label={t('avgScore')} value={`${p.average_percent}%`} />
        <StatCard label={t('quizzesTaken')} value={p.quizzes_taken} />
        <StatCard label={t('streak')} value={`${p.streak_days} 🔥`} />
        <StatCard label={t('doubtsAsked')} value={p.doubts_asked} hint={`${p.doubts_resolved} ${t('status_resolved').toLowerCase()}`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card">
          <h2 className="mb-4 font-bold">{t('weakAreas')}</h2>
          <WeakAreaBars areas={data.weak_areas} />
        </section>
        <section className="space-y-4">
          {data.alerts.length > 0 && <div className="card"><h2 className="mb-3 font-bold">{t('alerts')}</h2><AlertList alerts={data.alerts} /></div>}
          <div className="card grid grid-cols-2 gap-2">
            <Link to="/student/doubts" className="btn btn-primary">🤖 {t('askDoubt')}</Link>
            <Link to="/student/quiz" className="btn btn-secondary">📝 {t('quizzes')}</Link>
            <Link to="/student/planner" className="btn btn-secondary">📅 {t('planner')}</Link>
            <Link to="/student/careers" className="btn btn-secondary">🧭 {t('careerGuides')}</Link>
            {user.college_id && <Link to="/student/classes" className="btn btn-secondary">🏫 {t('classes')}</Link>}
            <button onClick={previewReport} className="btn btn-secondary">👪 {t('previewReport')}</button>
          </div>
          {report && <div className="card bg-indigo-50 text-sm leading-relaxed ring-indigo-200">{report}</div>}
        </section>
      </div>
    </div>
  );
}
