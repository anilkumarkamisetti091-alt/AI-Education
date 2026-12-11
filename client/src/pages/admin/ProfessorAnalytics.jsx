import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { ErrorBox, Spinner } from '../../components/ui.jsx';
import { useLang } from '../../context/LanguageContext.jsx';

export default function ProfessorAnalytics() {
  const { t } = useLang();
  const [professors, setProfessors] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.admin.professorAnalytics().then((data) => setProfessors(data.professors))
      .catch((err) => setError(err.message)).finally(() => setLoading(false));
  }, []);

  if (loading) return <Spinner />;
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">{t('professorAnalytics')}</h1>
      <p className="text-sm text-slate-600">{t('professorAnalyticsNote')}</p>
      <ErrorBox message={error} />
      {professors.length === 0 ? <div className="card text-sm text-slate-500">{t('noProfessors')}</div> : professors.map((professor) => (
        <section className="card space-y-3" key={professor.id}>
          <div>
            <h2 className="text-lg font-bold">{professor.name}</h2>
            <p className="text-sm text-slate-500">{professor.subjects?.length ? professor.subjects.join(', ') : t('subjectsNotSet')}</p>
          </div>
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Metric label={t('teachingClasses')} value={professor.class_count} />
            <Metric label={t('studentsTaught')} value={professor.student_count} />
            <Metric label={t('studentProgressAverage')} value={professor.student_average_quiz_percent == null ? '—' : `${Math.round(professor.student_average_quiz_percent)}%`} />
            <Metric label={t('attendanceRecorded')} value={professor.attendance_records} />
            <Metric label={t('assignmentsGraded')} value={`${professor.submissions_graded} / ${professor.assignments_created}`} />
            <Metric label={t('averageAssignmentGrade')} value={professor.average_assignment_grade == null ? '—' : `${Math.round(professor.average_assignment_grade)}%`} />
            <Metric label={t('doubtsAnswered')} value={professor.doubts_answered} />
            <Metric label={t('averageResponseTime')} value={professor.average_doubt_response_minutes == null ? '—' : `${Math.round(professor.average_doubt_response_minutes)} ${t('minutes')}`} />
            <Metric label={t('resourcesShared')} value={professor.resources_shared} />
          </dl>
        </section>
      ))}
    </div>
  );
}

function Metric({ label, value }) {
  return <div className="rounded-lg bg-slate-50 p-3"><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1 font-semibold">{value}</dd></div>;
}
