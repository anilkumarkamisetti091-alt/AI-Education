import { useEffect, useMemo, useState } from 'react';
import { api } from '../../api/client.js';
import { ErrorBox, Spinner } from '../../components/ui.jsx';

export default function AdminStudentReports() {
  const [students, setStudents] = useState([]);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setError('');
    setLoading(true);
    try {
      const { students: rows } = await api.admin.studentReports();
      setStudents(rows || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return students;
    return students.filter((s) =>
      s.name.toLowerCase().includes(q) ||
      s.email.toLowerCase().includes(q) ||
      (s.college_name || '').toLowerCase().includes(q));
  }, [students, query]);

  const totals = useMemo(() => {
    const attempts = students.reduce((sum, s) => sum + (s.quiz_attempts || 0), 0);
    const doubts = students.reduce((sum, s) => sum + (s.doubts_count || 0), 0);
    const safety = students.reduce((sum, s) => sum + (s.safety_reports_count || 0), 0);
    const withScores = students.filter((s) => s.avg_quiz_percent !== null && s.avg_quiz_percent !== undefined);
    const avgScore = withScores.length
      ? Math.round(withScores.reduce((sum, s) => sum + Number(s.avg_quiz_percent), 0) / withScores.length)
      : null;
    return { students: students.length, attempts, doubts, safety, avgScore };
  }, [students]);

  if (loading) return <Spinner />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Student reports</h1>
          <p className="text-sm text-slate-500">Administrator-only overview of student progress, quizzes, doubts, attendance, and reports.</p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={load}>Refresh</button>
      </div>

      <ErrorBox message={error} onRetry={load} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="card">
          <p className="text-xs font-medium text-slate-500">Students</p>
          <p className="text-2xl font-bold text-slate-900">{totals.students}</p>
        </div>
        <div className="card">
          <p className="text-xs font-medium text-slate-500">Quiz attempts</p>
          <p className="text-2xl font-bold text-slate-900">{totals.attempts}</p>
        </div>
        <div className="card">
          <p className="text-xs font-medium text-slate-500">Avg. quiz score</p>
          <p className="text-2xl font-bold text-indigo-700">{totals.avgScore !== null ? `${totals.avgScore}%` : '—'}</p>
        </div>
        <div className="card">
          <p className="text-xs font-medium text-slate-500">Doubts asked</p>
          <p className="text-2xl font-bold text-slate-900">{totals.doubts}</p>
        </div>
        <div className="card">
          <p className="text-xs font-medium text-slate-500">Safety reports</p>
          <p className="text-2xl font-bold text-amber-700">{totals.safety}</p>
        </div>
      </div>

      <div className="card">
        <label className="label" htmlFor="student-report-search">Search students</label>
        <input
          id="student-report-search"
          type="search"
          className="input"
          placeholder="Search by name, email, or college..."
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>

      {filtered.length === 0 ? (
        <p className="card text-sm text-slate-500">No student reports found.</p>
      ) : (
        <div className="space-y-3">
          {filtered.map((student) => {
            const attendanceRate = student.attendance_total
              ? `${Math.round((student.attendance_present / student.attendance_total) * 100)}% (${student.attendance_present}/${student.attendance_total})`
              : '—';
            return (
              <section key={student.id} className="card space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="font-bold text-slate-900">{student.name}</h2>
                    <p className="text-sm text-slate-600">{student.email}</p>
                    <p className="text-xs text-slate-500">
                      College: {student.college_name || 'Unassigned'} · Status: {student.active ? 'Active' : 'Suspended'}
                    </p>
                  </div>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${student.active ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
                    {student.active ? 'Active' : 'Suspended'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-5">
                  <div className="rounded bg-slate-50 p-2">
                    <p className="text-xs text-slate-500">Quizzes</p>
                    <p className="font-semibold">{student.quiz_attempts} ({student.avg_quiz_percent !== null && student.avg_quiz_percent !== undefined ? `${student.avg_quiz_percent}%` : '—'})</p>
                  </div>
                  <div className="rounded bg-slate-50 p-2">
                    <p className="text-xs text-slate-500">Doubts</p>
                    <p className="font-semibold">{student.doubts_count} ({student.doubts_escalated} escalated)</p>
                  </div>
                  <div className="rounded bg-slate-50 p-2">
                    <p className="text-xs text-slate-500">Classes</p>
                    <p className="font-semibold">{student.classes_count}</p>
                  </div>
                  <div className="rounded bg-slate-50 p-2">
                    <p className="text-xs text-slate-500">Attendance</p>
                    <p className="font-semibold">{attendanceRate}</p>
                  </div>
                  <div className="rounded bg-slate-50 p-2">
                    <p className="text-xs text-slate-500">Safety reports</p>
                    <p className="font-semibold">{student.safety_reports_count}</p>
                  </div>
                </div>

                {student.latest_report_text ? (
                  <details className="rounded border border-slate-200 bg-slate-50 p-2.5 text-sm">
                    <summary className="cursor-pointer font-medium text-indigo-700">
                      Latest progress report ({student.latest_report_date ? new Date(student.latest_report_date).toLocaleDateString() : 'recent'})
                    </summary>
                    <p className="mt-2 whitespace-pre-wrap text-slate-700">{student.latest_report_text}</p>
                  </details>
                ) : (
                  <p className="text-xs text-slate-400">No weekly progress report generated yet.</p>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
