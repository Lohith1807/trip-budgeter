import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { AppShellSkeleton } from '../components/ui';

export function ProtectedRoute() {
  const { user, loading } = useAuth();
  if (loading) return <AppShellSkeleton />;
  if (!user) return <Navigate to="/login" replace />;
  return <Outlet />;
}
