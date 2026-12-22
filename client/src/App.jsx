import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import Landing from './pages/Landing.jsx';
import Login from './pages/Login.jsx';
import AdminLogin from './pages/AdminLogin.jsx';
import Register from './pages/Register.jsx';
import ForgotPassword from './pages/ForgotPassword.jsx';
import AccountSettings from './pages/AccountSettings.jsx';
import StudentDashboard from './pages/student/Dashboard.jsx';
import DoubtSolver from './pages/student/DoubtSolver.jsx';
import Quiz from './pages/student/Quiz.jsx';
import Planner from './pages/student/Planner.jsx';
import CareerGuides from './pages/student/CareerGuides.jsx';
import DoubtInbox from './pages/professor/DoubtInbox.jsx';
import CreateQuiz from './pages/professor/CreateQuiz.jsx';
import Placements from './pages/professor/Placements.jsx';
import ClassHub from './pages/ClassHub.jsx';
import AdminDashboard from './pages/admin/Dashboard.jsx';
import AdminStudentReports from './pages/admin/StudentReports.jsx';
import AdminUsers from './pages/admin/Users.jsx';
import AdminApplications from './pages/admin/Applications.jsx';
import AdminColleges from './pages/admin/Colleges.jsx';
import ParentDashboard from './pages/parent/Dashboard.jsx';
import LinkChild from './pages/parent/LinkChild.jsx';
import SafetyReport from './pages/student/SafetyReport.jsx';
import SafetyReportQueue from './pages/SafetyReportQueue.jsx';
import StudentFees from './pages/student/Fees.jsx';
import AdminFees from './pages/admin/Fees.jsx';
import AdminCohorts from './pages/admin/Cohorts.jsx';
import CommunicationsSettings from './pages/CommunicationsSettings.jsx';
import ProfessorAnalytics from './pages/admin/ProfessorAnalytics.jsx';

// Each role gets its own area. ProtectedRoute sends people to the right place if they open the wrong one.
const area = (role, children) => (
  <ProtectedRoute role={role}><Layout /></ProtectedRoute>
);

function StartOnLanding({ children }) {
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    let hasSession = false;
    try {
      hasSession = Boolean(JSON.parse(localStorage.getItem('ec_session') || 'null')?.token);
    } catch { hasSession = false; }
    const entryRoutes = ['/', '/login', '/admin/login', '/register', '/forgot-password', '/account'];
    if (!hasSession && !entryRoutes.includes(location.pathname)) {
      navigate('/', { replace: true });
    }
  }, []);

  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <StartOnLanding>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/account" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
            <Route index element={<AccountSettings />} />
          </Route>

          <Route path="/student" element={area('student')}>
            <Route index element={<StudentDashboard />} />
            <Route path="doubts" element={<DoubtSolver />} />
            <Route path="quiz" element={<Quiz />} />
            <Route path="planner" element={<Planner />} />
            <Route path="careers" element={<CareerGuides />} />
            <Route path="classes" element={<ClassHub />} />
            <Route path="safety" element={<SafetyReport />} />
            <Route path="fees" element={<StudentFees />} />
            <Route path="settings" element={<CommunicationsSettings />} />
          </Route>

          <Route path="/professor" element={area('professor')}>
            <Route index element={<DoubtInbox />} />
            <Route path="quiz" element={<CreateQuiz />} />
            <Route path="classes" element={<ClassHub />} />
            <Route path="placements" element={<Placements />} />
            <Route path="safety" element={<SafetyReportQueue />} />
          </Route>

          <Route path="/parent" element={area('parent')}>
            <Route index element={<ParentDashboard />} />
            <Route path="link" element={<LinkChild />} />
          </Route>

          <Route path="/admin" element={area('admin')}>
            <Route index element={<AdminDashboard />} />
            <Route path="student-reports" element={<AdminStudentReports />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="applications" element={<AdminApplications />} />
            <Route path="colleges" element={<AdminColleges />} />
            <Route path="safety" element={<SafetyReportQueue />} />
            <Route path="cohorts" element={<AdminCohorts />} />
            <Route path="fees" element={<AdminFees />} />
            <Route path="professor-analytics" element={<ProfessorAnalytics />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </StartOnLanding>
    </BrowserRouter>
  );
}
