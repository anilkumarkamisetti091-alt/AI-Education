import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client.js';
import { useLang } from '../../context/LanguageContext.jsx';
import { Spinner, ErrorBox, StatCard, WeakAreaBars, AlertList } from '../../components/ui.jsx';

export default function ParentDashboard() {
  const { t } = useLang();
  const [children, setChildren] = useState(null);
  const [childId, setChildId] = useState(null);
  const [data, setData] = useState(null);
  const [fees, setFees] = useState(null);
  const [feeError, setFeeError] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api.parent.children().then((d) => { setChildren(d.children); if (d.children[0]) setChildId(d.children[0].id); }).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!childId) return;
    setData(null);
    setFees(null);
    api.parent.overview(childId).then(setData).catch((e) => setError(e.message));
    api.fees.parent(childId).then(setFees).catch((e) => setFeeError(e.message));
  }, [childId]);

  if (error && !children) return <ErrorBox message={error} />;
  if (!children) return <Spinner />;
  if (children.length === 0) {
    return (
      <div className="card mx-auto max-w-md text-center">
        <p className="mb-4 text-slate-600">{t('noChild')}</p>
        <Link to="/parent/link" className="btn btn-primary">{t('linkChild')}</Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t('childProgress')}</h1>
        {children.length > 1 && (
          <select className="input max-w-48" value={childId} onChange={(e) => setChildId(e.target.value)}>
            {children.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )}
      </div>
      <ErrorBox message={error} />
      {!data ? <Spinner /> : (
        <>
          <p className="text-lg font-semibold text-indigo-600">{data.child.name}</p>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label={t('avgScore')} value={`${data.progress.average_percent}%`} />
            <StatCard label={t('quizzesTaken')} value={data.progress.quizzes_taken} />
            <StatCard label={t('streak')} value={`${data.progress.streak_days} 🔥`} />
            <StatCard label={t('doubtsAsked')} value={data.progress.doubts_asked} />
          </div>
          {data.alerts.length > 0 && <div className="card"><h2 className="mb-3 font-bold">{t('alerts')}</h2><AlertList alerts={data.alerts} /></div>}
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="card"><h2 className="mb-4 font-bold">{t('weakAreas')}</h2><WeakAreaBars areas={data.weak_areas} /></section>
            <section className="card bg-indigo-50 ring-indigo-200">
              <h2 className="mb-3 font-bold">📩 {t('weeklyReport')}</h2>
              <p className="text-sm leading-relaxed">{data.report}</p>
            </section>
          </div>
          <section className="card space-y-3">
            <h2 className="font-bold">{t('feeRecords')}</h2>
            <ErrorBox message={feeError} />
            {!fees ? <Spinner /> : !fees.shared ? <p className="text-sm text-slate-500">{t('feesNotShared')}</p>
              : fees.fees.length === 0 ? <p className="text-sm text-slate-500">{t('noFeeRecords')}</p>
                : fees.fees.map((fee) => (
                  <div key={fee.id} className="flex flex-wrap justify-between gap-2 border-b py-2 last:border-0">
                    <span>{fee.description} · {t('due')}: {fee.due_date} · {t(fee.status)}</span>
                    <span>{(fee.amount_paise / 100).toLocaleString(undefined, { style: 'currency', currency: fee.currency })}</span>
                  </div>
                ))}
          </section>
        </>
      )}
    </div>
  );
}
