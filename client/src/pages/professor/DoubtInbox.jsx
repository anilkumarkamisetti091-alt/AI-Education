import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { useLang } from '../../context/LanguageContext.jsx';
import { Spinner, ErrorBox } from '../../components/ui.jsx';
import Markdown from '../../components/Markdown.jsx';

export default function DoubtInbox() {
  const { t } = useLang();
  const [tab, setTab] = useState('escalated');
  const [doubts, setDoubts] = useState(null);
  const [selected, setSelected] = useState(null);
  const [replies, setReplies] = useState([]);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const load = () => api.doubts.inbox(tab).then((d) => { setDoubts(d.doubts); setError(''); }).catch((e) => setError(e.message));

  // Refresh the list every 10 seconds so new doubts appear by themselves
  useEffect(() => { setDoubts(null); load(); const timer = setInterval(load, 10000); return () => clearInterval(timer); }, [tab]);

  const open = async (d) => {
    setSelected(d); setMessage('');
    try { setReplies((await api.doubts.get(d.id)).replies); } catch (e) { setError(e.message); }
  };

  const send = async (e) => {
    e.preventDefault();
    setSending(true);
    try {
      await api.doubts.reply(selected.id, message.trim());
      setSelected(null); setMessage('');
      await load();
    } catch (err) { setError(err.message); }
    finally { setSending(false); }
  };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">📥 {t('inbox')}</h1>
      <div className="flex gap-2">
        {[['escalated', 'pending'], ['resolved', 'resolved']].map(([key, label]) => (
          <button key={key} onClick={() => { setTab(key); setSelected(null); }}
            className={`btn ${tab === key ? 'btn-primary' : 'btn-secondary'}`}>{t(label)}</button>
        ))}
      </div>
      <ErrorBox message={error} />

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-2 lg:col-span-2">
          {doubts === null && <Spinner />}
          {doubts?.length === 0 && <p className="card text-center text-slate-500">{t('emptyInbox')}</p>}
          {doubts?.map((d) => (
            <button key={d.id} onClick={() => open(d)}
              className={`card w-full p-3 text-left hover:ring-indigo-300 ${selected?.id === d.id ? 'ring-2 ring-indigo-500' : ''}`}>
              <p className="text-xs uppercase tracking-wide text-slate-400">{d.subject} · {d.topic}</p>
              <p className="mt-1 line-clamp-2 text-sm font-medium">{d.question}</p>
              <p className="mt-1 text-xs text-slate-400">{new Date(d.created_at).toLocaleString()}</p>
            </button>
          ))}
        </div>

        <div className="lg:col-span-3">
          {selected && (
            <form onSubmit={send} className="card space-y-4">
              <div>
                <p className="text-xs font-semibold uppercase text-slate-400">{t('studentQuestion')}</p>
                <p className="mt-1 font-semibold">{selected.question}</p>
              </div>
              <details className="rounded-lg bg-slate-50 p-3">
                <summary className="cursor-pointer text-sm font-semibold">🤖 {t('aiAnswer')}</summary>
                <div className="mt-2 text-sm"><Markdown text={selected.ai_answer} /></div>
              </details>
              {replies.map((r) => <p key={r.id} className="rounded-lg bg-emerald-50 p-3 text-sm">{r.message}</p>)}
              {selected.status !== 'resolved' && (
                <>
                  <div>
                    <label className="label">{t('yourReply')}</label>
                    <textarea required rows={4} className="input" value={message} onChange={(e) => setMessage(e.target.value)} />
                  </div>
                  <button className="btn btn-success" disabled={sending || !message.trim()}>{sending ? t('loading') : t('sendReply')}</button>
                </>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
