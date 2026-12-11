import { useLang } from '../context/LanguageContext.jsx';

export function Spinner({ text }) {
  const { t } = useLang();
  return (
    <div className="flex items-center gap-2 py-6 text-slate-500">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
      <span className="text-sm">{text || t('loading')}</span>
    </div>
  );
}

export function ErrorBox({ message, onRetry }) {
  const { t } = useLang();
  if (!message) return null;
  return (
    <div className="flex items-start justify-between gap-3 rounded-lg bg-red-50 p-3 text-sm text-red-700 ring-1 ring-red-200">
      <span>{message}</span>
      {onRetry && <button onClick={onRetry} className="font-semibold underline">{t('retry')}</button>}
    </div>
  );
}

export function StatCard({ label, value, hint }) {
  return (
    <div className="card">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-1 text-3xl font-bold text-slate-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

const STATUS_STYLE = {
  ai: 'bg-indigo-100 text-indigo-700',
  escalated: 'bg-amber-100 text-amber-700',
  resolved: 'bg-emerald-100 text-emerald-700',
};
export function StatusBadge({ status }) {
  const { t } = useLang();
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[status] || ''}`}>{t('status_' + status)}</span>;
}

// Weak-area bars: longer red bar = weaker topic. accuracy can be null (topic seen only in doubts)
const LEVEL_COLOR = { weak: 'bg-red-500', average: 'bg-amber-400', strong: 'bg-emerald-500' };
export function WeakAreaBars({ areas }) {
  const { t } = useLang();
  if (!areas?.length) return <p className="text-sm text-slate-500">{t('noData')}</p>;
  return (
    <ul className="space-y-3">
      {areas.slice(0, 6).map((a) => (
        <li key={a.topic}>
          <div className="mb-1 flex justify-between text-sm">
            <span className="font-medium">{a.topic}</span>
            <span className="text-slate-500">{a.accuracy == null ? '-' : `${a.accuracy}%`}</span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-100">
            <div className={`h-2.5 rounded-full ${LEVEL_COLOR[a.level] || 'bg-slate-400'}`} style={{ width: `${Math.max(6, Math.round(a.weakness * 100))}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function AlertList({ alerts }) {
  if (!alerts?.length) return null;
  return (
    <ul className="space-y-2">
      {alerts.map((a, i) => (
        <li key={i} className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800 ring-1 ring-amber-200">⚠️ {a.message}</li>
      ))}
    </ul>
  );
}
