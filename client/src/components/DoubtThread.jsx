// Shows one doubt: question, AI answer, professor replies, and the Ask Professor button.
import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { useLang } from '../context/LanguageContext.jsx';
import Markdown from './Markdown.jsx';
import { StatusBadge, ErrorBox } from './ui.jsx';

export default function DoubtThread({ doubtId, onChanged }) {
  const { t } = useLang();
  const [state, setState] = useState(null); // { doubt, replies }
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => api.doubts.get(doubtId).then((d) => { setState(d); setError(''); }).catch((e) => setError(e.message));

  useEffect(() => { setState(null); load(); }, [doubtId]);

  // While the professor has not replied yet, check again every 5 seconds
  useEffect(() => {
    if (state?.doubt.status !== 'escalated') return;
    const timer = setInterval(() => { load(); onChanged?.(); }, 5000);
    return () => clearInterval(timer);
  }, [state?.doubt.status, doubtId]);

  const escalate = async () => {
    setBusy(true);
    try { await api.doubts.escalate(doubtId); await load(); onChanged?.(); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  if (!state) return error ? <ErrorBox message={error} onRetry={load} /> : null;
  const { doubt, replies } = state;
  const auto = doubt.escalated_reason === 'low_confidence' || doubt.escalated_reason === 'ai_flagged';

  return (
    <div className="card space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-400">{doubt.subject} · {doubt.topic}</p>
          <p className="mt-1 font-semibold">{doubt.question}</p>
        </div>
        <StatusBadge status={doubt.status} />
      </div>

      <div className="rounded-lg bg-indigo-50 p-4">
        <p className="mb-2 text-sm font-bold text-indigo-700">🤖 {t('answer')}</p>
        <Markdown text={doubt.ai_answer} />
        {doubt.follow_up_tip && <p className="mt-3 text-sm text-slate-600">💡 <b>{t('tryThis')}:</b> {doubt.follow_up_tip}</p>}
      </div>

      {auto && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{t('autoEscalated')}</p>}

      {doubt.status === 'ai' && (
        <button className="btn btn-primary" onClick={escalate} disabled={busy}>👩‍🏫 {t('askProfessor')}</button>
      )}
      {doubt.status === 'escalated' && replies.length === 0 && <p className="text-sm text-slate-500">⏳ {t('waitingProfessor')}</p>}

      {replies.length > 0 && (
        <div className="rounded-lg bg-emerald-50 p-4">
          <p className="mb-2 text-sm font-bold text-emerald-700">👩‍🏫 {t('professorReplies')}</p>
          {replies.map((r) => <p key={r.id} className="mb-1 text-sm">{r.message}</p>)}
        </div>
      )}
      <ErrorBox message={error} />
    </div>
  );
}
