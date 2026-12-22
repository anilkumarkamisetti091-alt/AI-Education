import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client.js';
import { ErrorBox, Spinner } from '../../components/ui.jsx';
import { useLang } from '../../context/LanguageContext.jsx';

export default function AdminDashboard() {
  const { t } = useLang();
  const [professors, setProfessors] = useState([]);
  const [studentsCount, setStudentsCount] = useState(0);
  const [safetyCount, setSafetyCount] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState('');

  const load = async () => {
    setError('');
    setLoading(true);
    try {
      const [profData, reportData, safetyData] = await Promise.all([
        api.admin.allProfessors('all'),
        api.admin.studentReports(),
        api.safetyReports.inbox(),
      ]);
      setProfessors(profData.professors || []);
      setStudentsCount((reportData.students || []).length);
      setSafetyCount((safetyData.reports || []).length);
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
      setProfessors((items) =>
        items.map((professor) => (professor.id === id ? { ...professor, verified: true } : professor)));
    } catch (e) {
      setError(e.message);
    } finally {
      setVerifying('');
    }
  };

  const pendingProfessors = professors.filter((p) => !p.verified);
  const verifiedProfessors = professors.filter((p) => p.verified);

  if (loading) return <Spinner />;
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">{t('adminDashboard')}</h1>
      <ErrorBox message={error} onRetry={load} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Link to="/admin/student-reports" className="card transition hover:border-indigo-300">
          <p className="text-xs font-medium text-slate-500">All student reports</p>
          <p className="text-2xl font-bold text-indigo-700">{studentsCount}</p>
          <p className="mt-1 text-xs font-medium text-indigo-600">Open reports →</p>
        </Link>
        <div className="card">
          <p className="text-xs font-medium text-slate-500">Pending professors</p>
          <p className="text-2xl font-bold text-amber-700">{pendingProfessors.length}</p>
        </div>
        <div className="card">
          <p className="text-xs font-medium text-slate-500">Verified professors</p>
          <p className="text-2xl font-bold text-emerald-700">{verifiedProfessors.length}</p>
        </div>
        <Link to="/admin/safety" className="card transition hover:border-indigo-300">
          <p className="text-xs font-medium text-slate-500">Safety reports</p>
          <p className="text-2xl font-bold text-slate-900">{safetyCount}</p>
          <p className="mt-1 text-xs font-medium text-indigo-600">Review inbox →</p>
        </Link>
      </div>

      <section className="card space-y-3">
        <h2 className="font-bold">{t('pendingProfessors')}</h2>
        {pendingProfessors.length === 0 ? (
          <p className="text-sm text-slate-500">{t('noPendingProfessors')}</p>
        ) : pendingProfessors.map((professor) => (
          <div key={professor.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 py-3 last:border-0">
            <div>
              <p className="font-semibold">{professor.name}</p>
              <p className="text-sm text-slate-500">{professor.email}</p>
              <p className="text-xs text-slate-500">
                College: {professor.college_name || 'Unassigned'} · {professor.subjects?.join(', ') || t('subjectsNotSet')}
              </p>
            </div>
            <button className="btn btn-primary" disabled={!!verifying} onClick={() => verify(professor.id)}>
              {verifying === professor.id ? t('loading') : t('verifyProfessor')}
            </button>
          </div>
        ))}
      </section>

      <section className="card space-y-3">
        <h2 className="font-bold">Verified professor accounts</h2>
        {verifiedProfessors.length === 0 ? (
          <p className="text-sm text-slate-500">No verified professor accounts yet.</p>
        ) : verifiedProfessors.map((professor) => (
          <div key={professor.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 py-3 last:border-0">
            <div>
              <p className="font-semibold">{professor.name}</p>
              <p className="text-sm text-slate-500">{professor.email}</p>
              <p className="text-xs text-slate-500">
                College: {professor.college_name || 'Unassigned'} · {professor.subjects?.join(', ') || t('subjectsNotSet')}
              </p>
            </div>
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">Verified</span>
          </div>
        ))}
      </section>
    </div>
  );
}
