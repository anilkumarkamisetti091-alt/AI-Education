import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function ProtectedRoute({ role, children }) {
  const { user, adminApplicationStatus } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (role && user.role !== role) return <Navigate to={`/${user.role}`} replace />;
  if (role === 'professor' && !user.verified) return <Navigate to="/account" replace />;
  if (role === 'student' && adminApplicationStatus === 'pending') return <Navigate to="/account" replace />;
  return children;
}
