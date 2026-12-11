import { useState } from 'react';
import { api } from '../../api/client.js';
import { useLang } from '../../context/LanguageContext.jsx';
import { ErrorBox } from '../../components/ui.jsx';

export default function LinkChild() {
  const { t } = useLang();
  const [identifier, setIdentifier] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setLoading(true);
    try { await api.parent.link(identifier.trim()); setDone(true); }
    catch (err) { setError(err.message); }
    finally { setLoading(false); }
  };

  return (
    <form onSubmit={submit} className="card mx-auto max-w-md space-y-4">
      <h1 className="text-xl font-bold">👪 {t('linkTitle')}</h1>
      <div>
        <label className="label">{t('inviteCode')}</label>
        <input required className="input" value={identifier} onChange={(e) => setIdentifier(e.target.value)} />
      </div>
      <ErrorBox message={error} />
      {done && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{t('pendingLink')}</p>}
      <button className="btn btn-primary" disabled={loading || !identifier.trim()}>{loading ? t('loading') : t('linkNow')}</button>
    </form>
  );
}
