import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { LoadingState, EmptyState } from '../components/States';

/**
 * Guards a group of routes. Not logged in → /login (and back here afterwards).
 * Wrong role → a "not allowed" message. The API checks roles too; this only
 * keeps the UI from showing pages the user cannot use.
 */
export default function ProtectedRoute({ roles }) {
  const { user, checking } = useAuth();
  const location = useLocation();

  if (checking) return <LoadingState label="Checking your session…" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (roles && !roles.includes(user.role)) {
    return (
      <EmptyState title="You do not have access to this page">
        This page is for {roles.join(' or ')} users.
      </EmptyState>
    );
  }
  return <Outlet />;
}
