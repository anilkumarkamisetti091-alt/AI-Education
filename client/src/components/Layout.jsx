import { NavLink, Outlet, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useLang } from '../context/LanguageContext.jsx';
import LanguageToggle from './LanguageToggle.jsx';
import NotificationBell from './NotificationBell.jsx';
import AccessibilityTools from './AccessibilityTools.jsx';

const NAV = {
  student: [['/student', 'dashboard', true], ['/student/doubts', 'doubts'], ['/student/quiz', 'quizzes'], ['/student/planner', 'planner'], ['/student/careers', 'careerGuides'], ['/student/classes', 'classes'], ['/student/fees', 'fees'], ['/student/safety', 'safetyReports'], ['/student/settings', 'parentSharing']],
  professor: [['/professor', 'inbox', true], ['/professor/quiz', 'createQuiz'], ['/professor/classes', 'classes'], ['/professor/placements', 'placements'], ['/professor/safety', 'safetyInbox']],
  parent: [['/parent', 'dashboard', true], ['/parent/link', 'linkChild']],
  admin: [['/admin', 'adminDashboard', true], ['/admin/student-reports', 'studentReports'], ['/admin/users', 'userManagement'], ['/admin/applications', 'applicationReview'], ['/admin/colleges', 'colleges'], ['/admin/cohorts', 'collegeCohorts'], ['/admin/fees', 'feeManagement'], ['/admin/professor-analytics', 'professorAnalytics'], ['/admin/safety', 'safetyInbox']],
  collegeAdmin: [['/admin', 'adminDashboard', true], ['/admin/student-reports', 'studentReports'], ['/admin/users', 'userManagement'], ['/admin/safety', 'safetyInbox']],
};

export default function Layout() {
  const { user, adminApplicationStatus, logout } = useAuth();
  const { t } = useLang();
  const navigate = useNavigate();
  const pendingProfessor = user.role === 'professor' && !user.verified;
  const pendingAdmin = user.role !== 'admin' && adminApplicationStatus === 'pending';
  const links = (pendingProfessor || pendingAdmin) ? [] : user.role === 'admin' && user.college_id ? NAV.collegeAdmin : NAV[user.role] || [];
  const visibleLinks = user.role !== 'admin' && !user.college_id
    ? links.filter(([to]) => !['/student/classes', '/student/fees', '/student/settings', '/professor/classes', '/professor/placements', '/professor/safety', '/parent/link'].includes(to))
    : links;

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link to={pendingAdmin ? '/account' : `/${user.role}`} className="text-lg font-bold text-indigo-600">🎓 {t('appName')}</Link>
          <nav className="flex flex-1 flex-wrap gap-1">
            {visibleLinks.map(([to, key, end]) => (
              <NavLink key={to} to={to} end={end}
                className={({ isActive }) => `rounded-lg px-3 py-1.5 text-sm font-medium ${isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100'}`}>
                {t(key)}
              </NavLink>
            ))}
            <NavLink to="/account"
              className={({ isActive }) => `rounded-lg px-3 py-1.5 text-sm font-medium ${isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100'}`}>
              {t('account')}
            </NavLink>
          </nav>
          <div className="flex items-center gap-2">
            <LanguageToggle />
            {!pendingProfessor && !pendingAdmin && <NotificationBell />}
            <span className="hidden text-sm text-slate-600 sm:inline">{user.name}</span>
            <button className="btn btn-secondary" onClick={() => { logout(); navigate('/'); }}>{t('logout')}</button>
          </div>
        </div>
        <div className="mx-auto max-w-6xl px-4 pb-2">
          <AccessibilityTools />
        </div>
      </header>
      <main className="mx-auto max-w-6xl space-y-4 px-4 py-6">
        {pendingAdmin && (
          <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            Your administrator application is waiting for approval. Administrator reports and professor verification unlock only after your account is approved and you sign in through the administrator login.
          </p>
        )}
        {!pendingAdmin && user.role !== 'admin' && !user.college_id && (
          <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{t('collegeNotAssigned')}</p>
        )}
        <Outlet />
      </main>
    </div>
  );
}
