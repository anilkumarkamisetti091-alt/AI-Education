import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { useLang } from '../context/LanguageContext.jsx';

// Polls every 10 seconds. If the backend has no /notifications yet, the bell just stays quiet.
export default function NotificationBell() {
  const { t } = useLang();
  const [data, setData] = useState({ notifications: [], unread: 0 });
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = () => api.notifications.list().then((d) => alive && setData(d)).catch(() => {});
    load();
    const timer = setInterval(load, 10000);
    return () => { alive = false; clearInterval(timer); };
  }, []);

  return (
    <div className="relative">
      <button onClick={() => { if (!open && data.unread > 0) { api.notifications.markRead().catch(() => {}); setTimeout(() => setData((d) => ({ ...d, unread: 0 })), 1500); } setOpen(!open); }} className="relative rounded-lg p-2 hover:bg-slate-100" aria-label={t('notifications')}>
        <span className="text-lg">🔔</span>
        {data.unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-xs font-bold text-white">{data.unread}</span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-20 mt-2 w-80 rounded-xl bg-white p-2 shadow-lg ring-1 ring-slate-200">
          <p className="px-2 py-1 text-sm font-semibold">{t('notifications')}</p>
          {data.notifications.length === 0 && <p className="px-2 py-3 text-sm text-slate-500">{t('noNotifications')}</p>}
          <ul className="max-h-72 overflow-auto">
            {data.notifications.map((n) => (
              <li key={n.id} className="rounded-lg px-2 py-2 text-sm hover:bg-slate-50">
                {n.message}
                <span className="block text-xs text-slate-400">{new Date(n.created_at).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
