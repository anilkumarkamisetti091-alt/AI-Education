import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { ErrorBox, Spinner } from '../../components/ui.jsx';
import { useLang } from '../../context/LanguageContext.jsx';

export default function AdminCohorts() {
  const { t } = useLang();
  const [cohorts, setCohorts] = useState([]);
  const [students, setStudents] = useState([]);
  const [members, setMembers] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [selectedStudent, setSelectedStudent] = useState('');
  const [form, setForm] = useState({ name: '', department: '', academic_year: '' });
  const [announcement, setAnnouncement] = useState({ title: '', message: '' });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = async (cohortId = selectedId) => {
    const data = await api.cohorts.list();
    setCohorts(data.cohorts);
    setStudents(data.students);
    const nextId = data.cohorts.some((cohort) => cohort.id === cohortId) ? cohortId : (data.cohorts[0]?.id || '');
    setSelectedId(nextId);
    if (nextId) setMembers((await api.cohorts.members(nextId)).students);
    else setMembers([]);
  };
  useEffect(() => { load('').catch((err) => setError(err.message)).finally(() => setLoading(false)); }, []);

  const create = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const { cohort } = await api.cohorts.create(form);
      setForm({ name: '', department: '', academic_year: '' });
      await load(cohort.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const addStudent = async () => {
    if (!selectedStudent) return;
    setError('');
    try {
      await api.cohorts.addStudent(selectedId, selectedStudent);
      setSelectedStudent('');
      await load(selectedId);
    } catch (err) {
      setError(err.message);
    }
  };

  const removeStudent = async (studentId) => {
    setError('');
    try {
      await api.cohorts.removeStudent(selectedId, studentId);
      await load(selectedId);
    } catch (err) {
      setError(err.message);
    }
  };

  const sendAnnouncement = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSaving(true);
    try {
      const result = await api.cohorts.announce(selectedId, announcement);
      setNotice(`${t('notifiedStudents')}: ${result.notified}`);
      setAnnouncement({ title: '', message: '' });
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Spinner />;
  const memberIds = new Set(members.map((member) => member.id));
  const availableStudents = students.filter((student) => !memberIds.has(student.id));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t('collegeCohorts')}</h1>
      <p className="text-sm text-slate-600">{t('cohortPrivacy')}</p>
      <ErrorBox message={error} />
      {notice && <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{notice}</p>}

      <form onSubmit={create} className="card grid gap-3 sm:grid-cols-3">
        <input className="input" required maxLength={100} placeholder={t('cohortName')} value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <input className="input" required maxLength={100} placeholder={t('department')} value={form.department}
          onChange={(e) => setForm({ ...form, department: e.target.value })} />
        <input className="input" required maxLength={30} placeholder={t('academicYear')} value={form.academic_year}
          onChange={(e) => setForm({ ...form, academic_year: e.target.value })} />
        <button className="btn btn-primary sm:col-span-3" disabled={saving}>{t('createCohort')}</button>
      </form>

      {cohorts.length === 0 ? <div className="card text-sm text-slate-500">{t('noCohorts')}</div> : (
        <section className="card space-y-4">
          <label className="block text-sm">{t('selectCohort')}
            <select className="input mt-1" value={selectedId} onChange={(e) => load(e.target.value).catch((err) => setError(err.message))}>
              {cohorts.map((cohort) => <option key={cohort.id} value={cohort.id}>{cohort.name} · {cohort.department} · {cohort.academic_year}</option>)}
            </select>
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <select className="input" value={selectedStudent} onChange={(e) => setSelectedStudent(e.target.value)}>
              <option value="">{t('chooseStudent')}</option>
              {availableStudents.map((student) => <option key={student.id} value={student.id}>{student.name}</option>)}
            </select>
            <button type="button" className="btn btn-secondary" disabled={!selectedStudent} onClick={addStudent}>{t('addToCohort')}</button>
          </div>
          {members.length === 0 ? <p className="text-sm text-slate-500">{t('noCohortStudents')}</p> : (
            <ul className="divide-y">{members.map((student) => (
              <li key={student.id} className="flex items-center justify-between gap-3 py-2">
                <span>{student.name}{student.grade ? ` · ${student.grade}` : ''}</span>
                <button className="btn btn-secondary" onClick={() => removeStudent(student.id)}>{t('remove')}</button>
              </li>
            ))}</ul>
          )}
        </section>
      )}

      {selectedId && (
        <form onSubmit={sendAnnouncement} className="card space-y-3">
          <h2 className="font-bold">{t('sendCohortNotice')}</h2>
          <input className="input" required maxLength={120} placeholder={t('announcementTitle')} value={announcement.title}
            onChange={(e) => setAnnouncement({ ...announcement, title: e.target.value })} />
          <textarea className="input min-h-24" required maxLength={1000} placeholder={t('announcementMessage')} value={announcement.message}
            onChange={(e) => setAnnouncement({ ...announcement, message: e.target.value })} />
          <p className="text-xs text-slate-500">{t('cohortDeliveryNote')}</p>
          <button className="btn btn-primary" disabled={saving || members.length === 0}>{t('sendAnnouncement')}</button>
        </form>
      )}
    </div>
  );
}
