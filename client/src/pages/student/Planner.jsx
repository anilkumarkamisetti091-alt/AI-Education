import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { useLang } from '../../context/LanguageContext.jsx';
import { ErrorBox } from '../../components/ui.jsx';

const TYPE_STYLE = {
  learn: 'bg-indigo-100 text-indigo-700', practice: 'bg-emerald-100 text-emerald-700',
  revise: 'bg-amber-100 text-amber-700', mock_test: 'bg-rose-100 text-rose-700',
};
const inDays = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

export default function Planner() {
  const { t, lang } = useLang();
  const [subjects, setSubjects] = useState([{ name: '', examDate: inDays(14) }]);
  const [dailyHours, setDailyHours] = useState(3);
  const [plan, setPlan] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { api.planner.me().then((d) => setPlan(d.plan)).catch(() => {}); }, []); // 404 = no plan yet

  const update = (i, k, v) => setSubjects(subjects.map((s, j) => (j === i ? { ...s, [k]: v } : s)));

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setLoading(true);
    try {
      const { plan } = await api.planner.generate({
        subjects: subjects.filter((s) => s.name.trim()), dailyHours: Number(dailyHours), language: lang,
      });
      setPlan(plan);
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">📅 {t('planner')}</h1>

      <form onSubmit={submit} className="card max-w-2xl space-y-4">
        {subjects.map((s, i) => (
          <div key={i} className="grid grid-cols-[1fr_auto_auto] items-end gap-3">
            <div><label className="label">{t('subject')}</label><input className="input" value={s.name} onChange={(e) => update(i, 'name', e.target.value)} placeholder={t('subjectPlaceholder')} /></div>
            <div><label className="label">{t('examDate')}</label><input type="date" className="input" min={inDays(0)} value={s.examDate} onChange={(e) => update(i, 'examDate', e.target.value)} /></div>
            {subjects.length > 1 && <button type="button" className="btn btn-secondary" onClick={() => setSubjects(subjects.filter((_, j) => j !== i))}>×</button>}
          </div>
        ))}
        {subjects.length < 6 && (
          <button type="button" className="text-sm font-semibold text-indigo-600" onClick={() => setSubjects([...subjects, { name: '', examDate: inDays(14) }])}>+ {t('addSubject')}</button>
        )}
        <div className="max-w-40">
          <label className="label">{t('dailyHours')}</label>
          <input type="number" min="0.5" max="12" step="0.5" className="input" value={dailyHours} onChange={(e) => setDailyHours(e.target.value)} />
        </div>
        <ErrorBox message={error} />
        <button className="btn btn-primary" disabled={loading || !subjects.some((s) => s.name.trim())}>{loading ? t('loading') : t('makePlan')}</button>
      </form>

      {plan && (
        <div className="space-y-4">
          {plan.summary && <p className="card bg-indigo-50 text-sm ring-indigo-200">{plan.summary}</p>}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {plan.days.map((d) => (
              <div key={d.date} className="card">
                <p className="mb-2 font-bold">{new Date(d.date + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}</p>
                <ul className="space-y-2">
                  {d.sessions.map((s, i) => (
                    <li key={i} className="text-sm">
                      <span className={`mr-2 rounded px-1.5 py-0.5 text-xs font-semibold ${TYPE_STYLE[s.type] || ''}`}>{s.minutes} {t('minutes')}</span>
                      <b>{s.subject}</b>: {s.topic}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {plan.milestones?.length > 0 && (
              <div className="card"><h3 className="mb-2 font-bold">🎯 {t('milestones')}</h3>
                <ul className="space-y-1 text-sm">{plan.milestones.map((m, i) => <li key={i}><b>{m.subject}</b> ({m.by_date}): {m.goal}</li>)}</ul></div>
            )}
            {plan.tips?.length > 0 && (
              <div className="card"><h3 className="mb-2 font-bold">💡 {t('tips')}</h3>
                <ul className="list-disc space-y-1 pl-5 text-sm">{plan.tips.map((x, i) => <li key={i}>{x}</li>)}</ul></div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
