import { useEffect, useMemo, useState } from 'react';
import { api } from '../../api/client.js';
import { useLang } from '../../context/LanguageContext.jsx';
import { ErrorBox, Spinner, StatCard } from '../../components/ui.jsx';

const STATUS_OPTIONS = ['placed', 'interviewing', 'offer_pending', 'higher_studies', 'not_placed'];
const STATUS_STYLE = {
  placed: 'bg-emerald-100 text-emerald-800',
  interviewing: 'bg-indigo-100 text-indigo-800',
  offer_pending: 'bg-amber-100 text-amber-800',
  higher_studies: 'bg-sky-100 text-sky-800',
  not_placed: 'bg-slate-100 text-slate-700',
};
const BAR_COLOR = {
  placed: 'bg-emerald-500',
  offer_pending: 'bg-amber-400',
  interviewing: 'bg-indigo-500',
  higher_studies: 'bg-sky-400',
  not_placed: 'bg-slate-300',
};

const emptyForm = () => ({
  student_id: '',
  student_name: '',
  student_email: '',
  department: '',
  graduation_year: String(new Date().getFullYear()),
  status: 'not_placed',
  company: '',
  role_title: '',
  package_lpa: '',
  placed_date: '',
  notes: '',
});

export default function Placements() {
  const { t } = useLang();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [yearFilter, setYearFilter] = useState('all');

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');

  const load = () => {
    setLoading(true);
    setError('');
    api.placements.list()
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const records = data?.records || [];
  const summary = data?.summary || { total: 0, placed: 0, interviewing: 0, offer_pending: 0, higher_studies: 0, not_placed: 0, placement_rate: 0, average_package_lpa: null, highest_package_lpa: null };
  const students = data?.students || [];
  const departments = data?.filters?.departments || [];
  const years = data?.filters?.years || [];

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (departmentFilter !== 'all' && r.department !== departmentFilter) return false;
      if (yearFilter !== 'all' && r.graduation_year !== yearFilter) return false;
      if (q) {
        const hay = [r.student_name, r.student_email, r.department, r.company, r.role_title, r.notes]
          .filter(Boolean).join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, search, statusFilter, departmentFilter, yearFilter]);

  const statusLabel = (s) => t(`placementStatus_${s}`);

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm());
    setFormError('');
    setNotice('');
    setShowForm(true);
  };

  const openEdit = (record) => {
    setEditingId(record.id);
    setForm({
      student_id: record.student_id || '',
      student_name: record.student_name || '',
      student_email: record.student_email || '',
      department: record.department || '',
      graduation_year: record.graduation_year || String(new Date().getFullYear()),
      status: record.status || 'not_placed',
      company: record.company || '',
      role_title: record.role_title || '',
      package_lpa: record.package_lpa ?? '',
      placed_date: record.placed_date || '',
      notes: record.notes || '',
    });
    setFormError('');
    setNotice('');
    setShowForm(true);
  };

  const pickStudent = (studentId) => {
    const found = students.find((s) => s.id === studentId);
    setForm((prev) => ({
      ...prev,
      student_id: studentId,
      student_name: found ? found.name : prev.student_name,
      student_email: found ? found.email : prev.student_email,
    }));
  };

  const submitForm = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    setNotice('');
    try {
      const payload = {
        ...form,
        student_id: form.student_id || null,
        package_lpa: form.package_lpa === '' ? null : Number(form.package_lpa),
      };
      if (editingId) {
        await api.placements.update(editingId, payload);
        setNotice(t('placementUpdated'));
      } else {
        await api.placements.create(payload);
        setNotice(t('placementAdded'));
      }
      setShowForm(false);
      setEditingId(null);
      setForm(emptyForm());
      load();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const removeRecord = async (record) => {
    if (globalThis.confirm && !globalThis.confirm(`${t('confirmDeletePlacement')} (${record.student_name})`)) return;
    setError('');
    setNotice('');
    try {
      await api.placements.remove(record.id);
      setNotice(t('placementDeleted'));
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading && !data) return <Spinner />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">💼 {t('placements')}</h1>
          <p className="mt-1 text-sm text-slate-600">
            {data?.college?.name ? `${data.college.name} · ` : ''}{t('placementsSubtitle')}
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreate}>
          + {t('addPlacementRecord')}
        </button>
      </div>

      <p role="note" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
        🔒 {t('placementsProfessorOnlyNote')}
      </p>

      {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 ring-1 ring-emerald-200">{notice}</p>}
      <ErrorBox message={error} onRetry={load} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard label={t('placementTotal')} value={summary.total} />
        <StatCard label={t('placementStatus_placed')} value={summary.placed} />
        <StatCard label={t('placementRate')} value={`${summary.placement_rate}%`} />
        <StatCard
          label={t('avgPackageLpa')}
          value={summary.average_package_lpa != null ? `${summary.average_package_lpa}` : '—'}
          hint={summary.average_package_lpa != null ? 'LPA' : undefined}
        />
        <StatCard
          label={t('highestPackageLpa')}
          value={summary.highest_package_lpa != null ? `${summary.highest_package_lpa}` : '—'}
          hint={summary.highest_package_lpa != null ? 'LPA' : undefined}
        />
      </div>

      {summary.total > 0 && (
        <section className="card space-y-3">
          <div className="flex h-3 overflow-hidden rounded-full bg-slate-100">
            {STATUS_OPTIONS.map((st) => {
              const count = summary[st] || 0;
              if (!count) return null;
              return (
                <div
                  key={st}
                  className={BAR_COLOR[st]}
                  style={{ width: `${(count / summary.total) * 100}%` }}
                  title={`${statusLabel(st)}: ${count}`}
                />
              );
            })}
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600">
            {STATUS_OPTIONS.map((st) => (
              <span key={st} className="inline-flex items-center gap-1.5">
                <span className={`h-2.5 w-2.5 rounded-full ${BAR_COLOR[st]}`} />
                {statusLabel(st)}: <b>{summary[st] || 0}</b>
              </span>
            ))}
          </div>
        </section>
      )}

      {showForm && (
        <form onSubmit={submitForm} className="card space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold">{editingId ? t('editPlacementRecord') : t('addPlacementRecord')}</h2>
            <button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>
              {t('cancel')}
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {students.length > 0 && (
              <div>
                <label htmlFor="pl-student-pick" className="label">{t('linkCollegeStudentOptional')}</label>
                <select
                  id="pl-student-pick"
                  className="input"
                  value={form.student_id}
                  onChange={(e) => pickStudent(e.target.value)}
                >
                  <option value="">{t('manualEntry')}</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} ({s.email})</option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label htmlFor="pl-name" className="label">{t('studentName')} *</label>
              <input
                id="pl-name"
                className="input"
                required
                value={form.student_name}
                onChange={(e) => setForm({ ...form, student_name: e.target.value })}
                placeholder={t('studentNamePlaceholder')}
              />
            </div>
            <div>
              <label htmlFor="pl-email" className="label">{t('email')}</label>
              <input
                id="pl-email"
                type="email"
                className="input"
                value={form.student_email}
                onChange={(e) => setForm({ ...form, student_email: e.target.value })}
                placeholder="student@college.edu"
              />
            </div>
            <div>
              <label htmlFor="pl-dept" className="label">{t('department')} *</label>
              <input
                id="pl-dept"
                className="input"
                required
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                placeholder={t('departmentPlaceholder')}
              />
            </div>
            <div>
              <label htmlFor="pl-year" className="label">{t('graduationYear')} *</label>
              <input
                id="pl-year"
                className="input"
                required
                pattern="\d{4}"
                value={form.graduation_year}
                onChange={(e) => setForm({ ...form, graduation_year: e.target.value })}
                placeholder="2026"
              />
            </div>
            <div>
              <label htmlFor="pl-status" className="label">{t('status')} *</label>
              <select
                id="pl-status"
                className="input"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                {STATUS_OPTIONS.map((st) => <option key={st} value={st}>{statusLabel(st)}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="pl-company" className="label">{t('company')}</label>
              <input
                id="pl-company"
                className="input"
                value={form.company}
                onChange={(e) => setForm({ ...form, company: e.target.value })}
                placeholder={t('companyPlaceholder')}
              />
            </div>
            <div>
              <label htmlFor="pl-role" className="label">{t('jobRole')}</label>
              <input
                id="pl-role"
                className="input"
                value={form.role_title}
                onChange={(e) => setForm({ ...form, role_title: e.target.value })}
                placeholder={t('jobRolePlaceholder')}
              />
            </div>
            <div>
              <label htmlFor="pl-package" className="label">{t('packageLpa')}</label>
              <input
                id="pl-package"
                type="number"
                min="0"
                max="500"
                step="0.1"
                className="input"
                value={form.package_lpa}
                onChange={(e) => setForm({ ...form, package_lpa: e.target.value })}
                placeholder="e.g. 6.5"
              />
            </div>
            <div>
              <label htmlFor="pl-date" className="label">{t('placementDate')}</label>
              <input
                id="pl-date"
                type="date"
                className="input"
                value={form.placed_date}
                onChange={(e) => setForm({ ...form, placed_date: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="pl-notes" className="label">{t('placementNotes')}</label>
              <input
                id="pl-notes"
                className="input"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder={t('placementNotesPlaceholder')}
              />
            </div>
          </div>

          <ErrorBox message={formError} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? t('loading') : editingId ? t('saveChanges') : t('addPlacementRecord')}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>
              {t('cancel')}
            </button>
          </div>
        </form>
      )}

      <section className="card space-y-4">
        <div className="grid gap-3 md:grid-cols-[1fr_auto_auto_auto]">
          <div>
            <label htmlFor="pl-search" className="label">{t('searchPlacements')}</label>
            <input
              id="pl-search"
              className="input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('searchPlacementsPlaceholder')}
            />
          </div>
          <div>
            <label htmlFor="pl-filter-status" className="label">{t('status')}</label>
            <select id="pl-filter-status" className="input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">{t('allStatuses')}</option>
              {STATUS_OPTIONS.map((st) => <option key={st} value={st}>{statusLabel(st)}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="pl-filter-dept" className="label">{t('department')}</label>
            <select id="pl-filter-dept" className="input" value={departmentFilter} onChange={(e) => setDepartmentFilter(e.target.value)}>
              <option value="all">{t('allDepartments')}</option>
              {departments.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="pl-filter-year" className="label">{t('graduationYear')}</label>
            <select id="pl-filter-year" className="input" value={yearFilter} onChange={(e) => setYearFilter(e.target.value)}>
              <option value="all">{t('allYears')}</option>
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
        </div>

        {filteredRecords.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">
            {records.length === 0 ? t('noPlacementRecords') : t('noPlacementMatches')}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2 pr-4">{t('studentName')}</th>
                  <th className="py-2 pr-4">{t('department')}</th>
                  <th className="py-2 pr-4">{t('graduationYear')}</th>
                  <th className="py-2 pr-4">{t('status')}</th>
                  <th className="py-2 pr-4">{t('company')} / {t('jobRole')}</th>
                  <th className="py-2 pr-4">{t('packageLpa')}</th>
                  <th className="py-2 text-right">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRecords.map((r) => (
                  <tr key={r.id} className="align-top">
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-slate-900">{r.student_name}</p>
                      {r.student_email && <p className="text-xs text-slate-500">{r.student_email}</p>}
                      {r.notes && <p className="mt-1 text-xs text-slate-600">{r.notes}</p>}
                    </td>
                    <td className="py-3 pr-4 text-slate-700">{r.department}</td>
                    <td className="py-3 pr-4 text-slate-700">{r.graduation_year}</td>
                    <td className="py-3 pr-4">
                      <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[r.status] || 'bg-slate-100 text-slate-700'}`}>
                        {statusLabel(r.status)}
                      </span>
                      {r.placed_date && <p className="mt-1 text-xs text-slate-500">{r.placed_date}</p>}
                    </td>
                    <td className="py-3 pr-4">
                      <p className="text-slate-800">{r.company || '—'}</p>
                      {r.role_title && <p className="text-xs text-slate-500">{r.role_title}</p>}
                    </td>
                    <td className="py-3 pr-4 text-slate-700">
                      {r.package_lpa != null ? `${r.package_lpa} LPA` : '—'}
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex gap-2">
                        <button type="button" className="btn btn-secondary px-2.5 py-1 text-xs" onClick={() => openEdit(r)}>
                          {t('edit')}
                        </button>
                        <button type="button" className="btn btn-secondary px-2.5 py-1 text-xs text-red-700 hover:bg-red-50" onClick={() => removeRecord(r)}>
                          {t('delete')}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
