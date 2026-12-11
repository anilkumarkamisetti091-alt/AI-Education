import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { useLang } from '../context/LanguageContext.jsx';
import { ErrorBox, Spinner } from '../components/ui.jsx';
import { api } from '../api/client.js';

export default function ClassHub() {
  const { user } = useAuth();
  const { t } = useLang();
  const isProfessor = user.role === 'professor';
  const [classes, setClasses] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [detail, setDetail] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [classForm, setClassForm] = useState({ title: '', subject: '' });
  const [joinCode, setJoinCode] = useState('');
  const [materialForm, setMaterialForm] = useState({ title: '', type: 'note', url: '' });
  const [rules, setRules] = useState([]);
  const [ruleForm, setRuleForm] = useState({ title: '', details: '' });
  const [assignments, setAssignments] = useState([]);
  const [assignmentForm, setAssignmentForm] = useState({ title: '', instructions: '', due_at: '' });
  const [submissions, setSubmissions] = useState({});
  const [submissionForms, setSubmissionForms] = useState({});
  const [attendance, setAttendance] = useState([]);
  const [attendanceStudents, setAttendanceStudents] = useState([]);
  const [attendanceDate, setAttendanceDate] = useState(() => new Date().toISOString().slice(0, 10));

  const loadClasses = async () => {
    const result = await api.classes.list();
    setClasses(result.classes);
  };

  useEffect(() => {
    api.classes.list()
      .then((result) => setClasses(result.classes))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const openClass = async (id) => {
    setError('');
    setAnalytics(null);
    setSelectedId(id);
    try {
      const [classDetail, classRules, classAssignments, classAttendance] = await Promise.all([
        api.classes.get(id),
        api.classes.rules(id),
        api.classes.assignments(id),
        api.classes.attendance(id, attendanceDate),
      ]);
      setDetail(classDetail);
      setRules(classRules.rules);
      setAssignments(classAssignments.assignments);
      setAttendance(classAttendance.attendance);
      setAttendanceStudents(classAttendance.students || []);
      setSubmissions({});
    } catch (e) {
      setError(e.message);
    }
  };

  const addRule = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.classes.addRule(selectedId, ruleForm);
      setRuleForm({ title: '', details: '' });
      await openClass(selectedId);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const acknowledgeRule = async (ruleId) => {
    setError('');
    try {
      await api.classes.acknowledgeRule(ruleId);
      await openClass(selectedId);
    } catch (err) {
      setError(err.message);
    }
  };

  const createAssignment = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.classes.createAssignment(selectedId, {
        ...assignmentForm,
        due_at: new Date(assignmentForm.due_at).toISOString(),
      });
      setAssignmentForm({ title: '', instructions: '', due_at: '' });
      await openClass(selectedId);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const submitAssignment = async (e, assignmentId) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.classes.submitAssignment(assignmentId, { response: submissionForms[assignmentId] || '' });
      await openClass(selectedId);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const loadSubmissions = async (assignmentId) => {
    setError('');
    try {
      const result = await api.classes.submissions(assignmentId);
      setSubmissions((previous) => ({ ...previous, [assignmentId]: result.submissions }));
    } catch (err) {
      setError(err.message);
    }
  };

  const gradeSubmission = async (assignmentId, studentId, grade, feedback) => {
    setError('');
    try {
      await api.classes.gradeSubmission(assignmentId, studentId, { grade: Number(grade), feedback });
      await loadSubmissions(assignmentId);
    } catch (err) {
      setError(err.message);
    }
  };

  const markAttendance = async (studentId, status) => {
    setError('');
    try {
      await api.classes.markAttendance(selectedId, studentId, { date: attendanceDate, status });
      const result = await api.classes.attendance(selectedId, attendanceDate);
      setAttendance(result.attendance);
    } catch (err) {
      setError(err.message);
    }
  };

  const changeAttendanceDate = async (date) => {
    setAttendanceDate(date);
    if (!selectedId || !date) return;
    setError('');
    try {
      const result = await api.classes.attendance(selectedId, date);
      setAttendance(result.attendance);
    } catch (err) {
      setError(err.message);
    }
  };

  const createClass = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const { class: created } = await api.classes.create(classForm);
      setClassForm({ title: '', subject: '' });
      await loadClasses();
      await openClass(created.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const joinClass = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const { class: joined } = await api.classes.join(joinCode.trim());
      setJoinCode('');
      await loadClasses();
      await openClass(joined.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const addMaterial = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await api.classes.addMaterial(selectedId, materialForm);
      setMaterialForm({ title: '', type: 'note', url: '' });
      await openClass(selectedId);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const loadAnalytics = async () => {
    setError('');
    try {
      setAnalytics(await api.classes.analytics(selectedId));
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) return <Spinner />;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t('classes')}</h1>
      <ErrorBox message={error} />

      {isProfessor ? (user.verified ? (
        <form onSubmit={createClass} className="card grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <input className="input" required maxLength={120} placeholder={t('className')} value={classForm.title}
            onChange={(e) => setClassForm({ ...classForm, title: e.target.value })} />
          <input className="input" required maxLength={60} placeholder={t('classSubject')} value={classForm.subject}
            onChange={(e) => setClassForm({ ...classForm, subject: e.target.value })} />
          <button className="btn btn-primary" disabled={saving}>{t('createClass')}</button>
        </form>
      ) : <div className="card text-sm text-amber-800">{t('professorNeedsVerification')}</div>) : (
        <form onSubmit={joinClass} className="card flex flex-col gap-3 sm:flex-row">
          <input className="input" required maxLength={20} autoCapitalize="characters" placeholder={t('enterCode')}
            value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase())} />
          <button className="btn btn-primary" disabled={saving}>{t('joinClass')}</button>
        </form>
      )}

      <section className="grid gap-6 lg:grid-cols-[minmax(16rem,1fr)_2fr]">
        <div className="card space-y-3">
          <h2 className="font-bold">{t('myClasses')}</h2>
          {classes.length === 0 ? <p className="text-sm text-slate-500">{t('noClasses')}</p> : classes.map((item) => (
            <button key={item.id} onClick={() => openClass(item.id)}
              className={`w-full rounded-lg border p-3 text-left hover:border-indigo-400 ${selectedId === item.id ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200'}`}>
              <span className="block font-semibold">{item.title}</span>
              <span className="text-sm text-slate-500">{item.subject}{item.professor_name ? ` · ${item.professor_name}` : ''}</span>
              {isProfessor && <span className="mt-1 block text-xs text-slate-500">{item.student_count} {t('students')}</span>}
            </button>
          ))}
        </div>

        <div className="space-y-4">
          {!detail ? (
            <div className="card text-sm text-slate-500">{t('selectClass')}</div>
          ) : (
            <>
              <section className="card space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-bold">{detail.class.title}</h2>
                    <p className="text-sm text-slate-500">{detail.class.subject}</p>
                  </div>
                  {isProfessor && <div className="rounded-lg bg-indigo-50 px-3 py-2 text-sm">
                    {t('classCode')}: <strong className="select-all">{detail.class.join_code}</strong>
                  </div>}
                </div>
                {isProfessor && <button className="btn btn-secondary" onClick={loadAnalytics}>{t('classProgress')}</button>}
              </section>

              {analytics && (
                <section className="card space-y-3">
                  <h3 className="font-bold">{t('classProgress')} · {t('classAverage')}: {analytics.class_average == null ? '-' : `${analytics.class_average}%`}</h3>
                  {analytics.students.length === 0 ? <p className="text-sm text-slate-500">{t('noStudents')}</p> : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead><tr className="border-b text-slate-500">
                          <th className="py-2 pr-3">{t('studentName')}</th><th className="py-2 pr-3">{t('average')}</th>
                          <th className="py-2 pr-3">{t('weakestTopic')}</th><th className="py-2">{t('needsSupport')}</th>
                        </tr></thead>
                        <tbody>{analytics.students.map((student) => (
                          <tr key={student.id} className="border-b last:border-0">
                            <td className="py-2 pr-3">{student.name}</td>
                            <td className="py-2 pr-3">{student.quizzes_taken ? `${student.average_percent}%` : '-'}</td>
                            <td className="py-2 pr-3">{student.weakest_topic || '-'}</td>
                            <td className="py-2">{student.struggling ? '⚠' : '—'}</td>
                          </tr>
                        ))}</tbody>
                      </table>
                    </div>
                  )}
                </section>
              )}

              <section className="card space-y-3">
                <h3 className="font-bold">{t('studyResources')}</h3>
                {detail.materials.length === 0 ? <p className="text-sm text-slate-500">{t('noResources')}</p> : (
                  <ul className="space-y-2">{detail.materials.map((material) => (
                    <li key={material.id} className="rounded-lg bg-slate-50 p-3">
                      <a className="font-medium text-indigo-700 underline" href={material.url} target="_blank" rel="noreferrer">
                        {material.title}
                      </a>
                      <span className="ml-2 text-xs uppercase text-slate-500">{material.type}</span>
                    </li>
                  ))}</ul>
                )}
              </section>

              {isProfessor && (
                <form onSubmit={addMaterial} className="card space-y-3">
                  <h3 className="font-bold">{t('addResource')}</h3>
                  <input className="input" required maxLength={150} placeholder={t('resourceTitle')}
                    value={materialForm.title} onChange={(e) => setMaterialForm({ ...materialForm, title: e.target.value })} />
                  <div className="grid gap-3 sm:grid-cols-[auto_1fr]">
                    <select className="input" value={materialForm.type} onChange={(e) => setMaterialForm({ ...materialForm, type: e.target.value })}>
                      {['note', 'video', 'pdf'].map((type) => <option key={type} value={type}>{type}</option>)}
                    </select>
                    <input className="input" type="url" required placeholder={t('resourceUrl')}
                      value={materialForm.url} onChange={(e) => setMaterialForm({ ...materialForm, url: e.target.value })} />
                  </div>
                  <button className="btn btn-primary" disabled={saving}>{t('saveResource')}</button>
                </form>
              )}

              <section className="card space-y-3">
                <h3 className="font-bold">{t('classRules')}</h3>
                {rules.length === 0 ? <p className="text-sm text-slate-500">{t('noRules')}</p> : (
                  <ul className="space-y-2">{rules.map((rule) => (
                    <li key={rule.id} className="rounded-lg bg-slate-50 p-3">
                      <p className="font-medium">{rule.title}</p>
                      <p className="whitespace-pre-wrap text-sm text-slate-600">{rule.details}</p>
                      {isProfessor && <p className="mt-1 text-xs text-slate-500">{rule.acknowledgement_count}/{rule.student_count} {t('acknowledgementProgress')}</p>}
                      {!isProfessor && (rule.acknowledged
                        ? <span className="mt-2 inline-block text-sm text-green-700">{t('acknowledged')}</span>
                        : <button className="btn btn-secondary mt-2" onClick={() => acknowledgeRule(rule.id)}>{t('acknowledge')}</button>)}
                    </li>
                  ))}</ul>
                )}
              </section>

              {isProfessor && (
                <form onSubmit={addRule} className="card space-y-3">
                  <h3 className="font-bold">{t('addRule')}</h3>
                  <input className="input" required maxLength={120} placeholder={t('ruleTitle')} value={ruleForm.title}
                    onChange={(e) => setRuleForm({ ...ruleForm, title: e.target.value })} />
                  <textarea className="input min-h-24" required maxLength={2000} placeholder={t('ruleDetails')} value={ruleForm.details}
                    onChange={(e) => setRuleForm({ ...ruleForm, details: e.target.value })} />
                  <button className="btn btn-primary" disabled={saving}>{t('addRule')}</button>
                </form>
              )}

              <section className="card space-y-3">
                <h3 className="font-bold">{t('assignments')}</h3>
                {assignments.length === 0 ? <p className="text-sm text-slate-500">{t('noAssignments')}</p> : (
                  <ul className="space-y-3">{assignments.map((assignment) => (
                    <li key={assignment.id} className="rounded-lg bg-slate-50 p-3">
                      <p className="font-medium">{assignment.title}</p>
                      <p className="whitespace-pre-wrap text-sm text-slate-600">{assignment.instructions}</p>
                      <p className="mt-1 text-xs text-slate-500">{t('due')}: {new Date(assignment.due_at).toLocaleString()}</p>
                      {isProfessor ? (
                        <div className="mt-2 space-y-2">
                          <button className="btn btn-secondary" onClick={() => loadSubmissions(assignment.id)}>{t('viewSubmissions')}</button>
                          {(submissions[assignment.id] || []).map((submission) => (
                            <SubmissionReview key={submission.student_id} submission={submission} t={t}
                              onGrade={(grade, feedback) => gradeSubmission(assignment.id, submission.student_id, grade, feedback)} />
                          ))}
                        </div>
                      ) : assignment.submitted_at ? (
                        <div className="mt-2 space-y-1 text-sm">
                          <p className="text-green-700">{t('submitted')}{new Date(assignment.submitted_at) > new Date(assignment.due_at) ? ` · ${t('late')}` : ''}{assignment.grade != null ? ` · ${t('grade')}: ${assignment.grade}/100` : ''}</p>
                          <p className="whitespace-pre-wrap">{assignment.submission_response}</p>
                          {assignment.feedback && <p className="text-slate-600">{t('feedback')}: {assignment.feedback}</p>}
                        </div>
                      ) : (
                        <form onSubmit={(e) => submitAssignment(e, assignment.id)} className="mt-3 space-y-2">
                          <textarea className="input min-h-24" required maxLength={10000} placeholder={t('submission')}
                            value={submissionForms[assignment.id] || ''}
                            onChange={(e) => setSubmissionForms({ ...submissionForms, [assignment.id]: e.target.value })} />
                          <button className="btn btn-primary" disabled={saving}>{t('submitWork')}</button>
                        </form>
                      )}
                    </li>
                  ))}</ul>
                )}
              </section>

              {isProfessor && (
                <form onSubmit={createAssignment} className="card space-y-3">
                  <h3 className="font-bold">{t('createAssignment')}</h3>
                  <input className="input" required maxLength={150} placeholder={t('assignmentTitle')} value={assignmentForm.title}
                    onChange={(e) => setAssignmentForm({ ...assignmentForm, title: e.target.value })} />
                  <textarea className="input min-h-24" required maxLength={5000} placeholder={t('instructions')} value={assignmentForm.instructions}
                    onChange={(e) => setAssignmentForm({ ...assignmentForm, instructions: e.target.value })} />
                  <label className="block text-sm">{t('due')}
                    <input className="input mt-1" type="datetime-local" required value={assignmentForm.due_at}
                      onChange={(e) => setAssignmentForm({ ...assignmentForm, due_at: e.target.value })} />
                  </label>
                  <button className="btn btn-primary" disabled={saving}>{t('createAssignment')}</button>
                </form>
              )}

              <section className="card space-y-3">
                <h3 className="font-bold">{t('attendance')}</h3>
                <label className="block text-sm">{t('attendanceDate')}
                  <input className="input mt-1 max-w-56" type="date" value={attendanceDate}
                    onChange={(e) => changeAttendanceDate(e.target.value)} />
                </label>
                {isProfessor ? attendanceStudents.length === 0 ? <p className="text-sm text-slate-500">{t('noStudents')}</p> : (
                  <ul className="divide-y">{attendanceStudents.map((student) => {
                    const record = attendance.find((entry) => entry.student_id === student.id);
                    return <li key={student.id} className="flex items-center justify-between gap-3 py-2">
                      <span>{student.name}</span>
                      <select className="input max-w-40" aria-label={`${t('attendance')} ${student.name}`}
                        value={record?.status || ''} onChange={(e) => markAttendance(student.id, e.target.value)}>
                        <option value="" disabled>{t('markAttendance')}</option>
                        {['present', 'absent', 'late', 'excused'].map((status) => <option key={status} value={status}>{t(status)}</option>)}
                      </select>
                    </li>;
                  })}</ul>
                ) : attendance.length === 0 ? <p className="text-sm text-slate-500">{t('attendanceNotRecorded')}</p> : (
                  <p className="text-sm">{t('attendanceStatus')}: <strong>{t(attendance[0].status)}</strong></p>
                )}
              </section>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

function SubmissionReview({ submission, t, onGrade }) {
  const [grade, setGrade] = useState(submission.grade ?? '');
  const [feedback, setFeedback] = useState(submission.feedback || '');
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <p className="font-medium">{submission.student_name}</p>
      <p className="my-2 whitespace-pre-wrap text-sm">{submission.response}</p>
      <div className="grid gap-2 sm:grid-cols-[8rem_1fr_auto]">
        <input className="input" type="number" min="0" max="100" step="1" required aria-label={t('grade')} value={grade}
          onChange={(e) => setGrade(e.target.value)} />
        <input className="input" maxLength={2000} placeholder={t('feedback')} value={feedback}
          onChange={(e) => setFeedback(e.target.value)} />
        <button className="btn btn-secondary" onClick={() => onGrade(grade, feedback)}>{t('saveGrade')}</button>
      </div>
    </div>
  );
}
