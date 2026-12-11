import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { ErrorBox, Spinner } from '../../components/ui.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLang } from '../../context/LanguageContext.jsx';

export default function AdminUsers() {
  const { user: currentUser } = useAuth();
  const { t } = useLang();
  const [users, setUsers] = useState([]);
  const [colleges, setColleges] = useState([]);
  const [collegeSelections, setCollegeSelections] = useState({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');

  const load = async () => {
    setError('');
    setLoading(true);
    try {
      const usersResult = await api.admin.users();
      setUsers(usersResult.users);
      if (!currentUser?.college_id) setColleges((await api.admin.colleges()).colleges);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const runForUser = async (target, action) => {
    setError('');
    setBusyId(target.id);
    try {
      await action();
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId('');
    }
  };

  const setActive = (target) => {
    const active = !target.active;
    if (!active && !window.confirm(t('confirmSuspendUser'))) return;
    runForUser(target, () => api.admin.setUserActive(target.id, active));
  };

  const remove = (target) => {
    if (!window.confirm(`${t('confirmDeleteManagedUser')} ${target.email}`)) return;
    runForUser(target, () => api.admin.deleteUser(target.id));
  };

  const assignCollege = (target) => {
    const collegeId = collegeSelections[target.id];
    if (!collegeId) return;
    runForUser(target, () => api.admin.assignUserCollege(target.id, collegeId));
  };

  if (loading) return <Spinner />;
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">{t('userManagement')}</h1>
      <ErrorBox message={error} onRetry={load} />
      <section className="card space-y-2">
        <h2 className="font-bold">{t('allUsers')}</h2>
        <p className="text-sm text-slate-600">{t('userManagementScope')}</p>
      </section>
      <section className="space-y-3">
        {users.map((target) => {
          const isSelf = target.id === currentUser?.id;
          return (
            <article key={target.id} className="card flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="font-semibold">{target.name}</p>
                <p className="break-all text-sm text-slate-600">{target.email}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {t(target.role)} · {t('userStatus')}: {target.active ? t('active') : t('suspended')}
                  {' · '}{target.role === 'admin' && !target.college_id ? t('platformOwner') : target.college_name || t('unassigned')}
                  {isSelf ? ` · ${t('cannotManageSelf')}` : ''}
                </p>
              </div>
              {!isSelf && (
                <div className="flex flex-wrap gap-2">
                  {!currentUser?.college_id && !target.college_id && target.role !== 'admin' && colleges.length > 0 && (
                    <>
                      <select className="input max-w-56" aria-label={`${t('assignCollege')}: ${target.name}`}
                        value={collegeSelections[target.id] || ''}
                        onChange={(event) => setCollegeSelections((current) => ({ ...current, [target.id]: event.target.value }))}>
                        <option value="">{t('assignCollege')}</option>
                        {colleges.map((college) => <option key={college.id} value={college.id}>{college.name}</option>)}
                      </select>
                      <button className="btn btn-secondary" disabled={!!busyId || !collegeSelections[target.id]}
                        onClick={() => assignCollege(target)}>{t('assignCollege')}</button>
                    </>
                  )}
                  <button className="btn btn-secondary" disabled={!!busyId} onClick={() => setActive(target)}>
                    {busyId === target.id ? t('loading') : target.active ? t('suspendUser') : t('reactivateUser')}
                  </button>
                  <button className="btn btn-secondary text-red-700" disabled={!!busyId} onClick={() => remove(target)}>
                    {busyId === target.id ? t('loading') : t('deleteUser')}
                  </button>
                </div>
              )}
            </article>
          );
        })}
        {users.length === 0 && <p className="card text-sm text-slate-500">{t('noData')}</p>}
      </section>
    </div>
  );
}
