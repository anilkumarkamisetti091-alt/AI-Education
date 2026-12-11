// Student dashboard card: your invite code + parents waiting for your approval (privacy: a parent sees nothing until you approve)
import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { useLang } from '../context/LanguageContext.jsx';

export default function LinkRequests() {
  const { t } = useLang();
  const [code, setCode] = useState('');
  const [requests, setRequests] = useState([]);

  const load = () => api.links.pending().then((d) => setRequests(d.requests)).catch(() => {});
  useEffect(() => {
    api.auth.me().then((d) => setCode(d.user.invite_code || '')).catch(() => {});
    load();
    const timer = setInterval(load, 10000);
    return () => clearInterval(timer);
  }, []);

  const decide = async (id, action) => {
    try { await api.links[action](id); } catch { /* shown again on next refresh */ }
    load();
  };

  if (!code && requests.length === 0) return null;
  return (
    <div className="card space-y-3">
      <h2 className="font-bold">👪 {t('parentRequests')}</h2>
      {code && (
        <p className="text-sm text-slate-600">
          {t('yourInviteCode')}: <span className="rounded bg-slate-100 px-2 py-0.5 font-mono font-bold tracking-widest text-slate-900">{code}</span>
          <span className="block text-xs text-slate-400">{t('shareCodeHint')}</span>
        </p>
      )}
      {requests.map((r) => (
        <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 p-3 ring-1 ring-amber-200">
          <span className="text-sm"><b>{r.parent_name}</b> {t('wantsToLink')}</span>
          <span className="flex gap-2">
            <button className="btn btn-success py-1" onClick={() => decide(r.id, 'approve')}>{t('approve')}</button>
            <button className="btn btn-secondary py-1" onClick={() => decide(r.id, 'reject')}>{t('reject')}</button>
          </span>
        </div>
      ))}
    </div>
  );
}
