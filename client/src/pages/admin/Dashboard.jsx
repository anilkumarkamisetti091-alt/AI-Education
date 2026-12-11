import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { ErrorBox, Spinner } from '../../components/ui.jsx';
import { useLang } from '../../context/LanguageContext.jsx';

export default function AdminDashboard() {
  const { t } = useLang();
  const [professors, setProfessors] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState('');

  const load = async () => {
    setError('');
    try {
      setProfessors((await api.admin.professors()).professors);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const verify = async (id) => {
    setError('');
    setVerifying(id);
    try {
      await api.admin.verifyProfessor(id);
      setProfessors((items) => items.filter((professor) => professor.id !== id));
    } catch (e) {
      setError(e.message);
    } finally {
      setVerifying('');
    }
  };

  if (loading) return <Spinner />;
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">{t('adminDashboard')}</h1>
      <ErrorBox message={error} onRetry={load} />
      <section className="card space-y-3">
        <h2 className="font-bold">{t('pendingProfessors')}</h2>
        {professors.length === 0 ? <p className="text-sm text-slate-500">{t('noPendingProfessors')}</p> : professors.map((professor) => (
          <div key={professor.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 py-3 last:border-0">
            <div>
              <p className="font-semibold">{professor.name}</p>
              <p className="text-sm text-slate-500">{professor.email}</p>
              <p className="text-xs text-slate-500">{professor.subjects?.join(', ') || t('subjectsNotSet')}</p>
            </div>
            <button className="btn btn-primary" disabled={!!verifying} onClick={() => verify(professor.id)}>
              {verifying === professor.id ? t('loading') : t('verifyProfessor')}
            </button>
          </div>
        ))}
      </section>
    </div>
  );
}
