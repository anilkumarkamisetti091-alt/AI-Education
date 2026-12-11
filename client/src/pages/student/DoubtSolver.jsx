import { useEffect, useRef, useState } from 'react';
import { api } from '../../api/client.js';
import { useLang } from '../../context/LanguageContext.jsx';
import { ErrorBox, StatusBadge } from '../../components/ui.jsx';
import DoubtThread from '../../components/DoubtThread.jsx';
import { fileToResizedDataUrl } from '../../components/imageUtil.js';

export default function DoubtSolver() {
  const { t, lang } = useLang();
  const [question, setQuestion] = useState('');
  const [image, setImage] = useState(null);       // data URL
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [history, setHistory] = useState([]);
  const [openId, setOpenId] = useState(null);
  const fileRef = useRef();

  const loadHistory = () => api.doubts.mine().then((d) => setHistory(d.doubts)).catch(() => {});
  useEffect(() => { loadHistory(); }, []);

  const pickPhoto = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try { setImage(await fileToResizedDataUrl(file)); setError(''); } catch (err) { setError(err.message); }
  };

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setLoading(true);
    try {
      const { doubt } = await api.doubts.create({
        question: question.trim() || undefined,
        image: image ? { data: image, mediaType: 'image/jpeg' } : undefined,
        language: lang, // the answer comes back in the language chosen in the top bar
      });
      setOpenId(doubt.id);
      setQuestion(''); setImage(null); if (fileRef.current) fileRef.current.value = '';
      loadHistory();
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <h1 className="text-2xl font-bold">🤖 {t('askDoubt')}</h1>

        <form onSubmit={submit} className="card space-y-3">
          <textarea className="input" rows={4} placeholder={t('typeQuestion')} value={question} onChange={(e) => setQuestion(e.target.value)} />
          {image && (
            <div className="relative inline-block">
              <img src={image} alt="question" className="max-h-48 rounded-lg ring-1 ring-slate-200" />
              <button type="button" onClick={() => { setImage(null); fileRef.current.value = ''; }}
                className="absolute -right-2 -top-2 h-6 w-6 rounded-full bg-red-500 text-xs font-bold text-white">×</button>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <label className="btn btn-secondary cursor-pointer">
              📷 {t('addPhoto')}
              <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={pickPhoto} />
            </label>
            <button className="btn btn-primary" disabled={loading || (!question.trim() && !image)}>
              {loading ? t('loading') : t('solve')}
            </button>
          </div>
          <ErrorBox message={error} />
        </form>

        {openId && <DoubtThread doubtId={openId} onChanged={loadHistory} />}
      </div>

      <aside>
        <h2 className="mb-3 font-bold">{t('myDoubts')}</h2>
        <ul className="space-y-2">
          {history.map((d) => (
            <li key={d.id}>
              <button onClick={() => setOpenId(d.id)}
                className={`card w-full p-3 text-left hover:ring-indigo-300 ${openId === d.id ? 'ring-2 ring-indigo-500' : ''}`}>
                <p className="line-clamp-2 text-sm font-medium">{d.question}</p>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-xs text-slate-400">{d.topic}</span>
                  <StatusBadge status={d.status} />
                </div>
              </button>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
