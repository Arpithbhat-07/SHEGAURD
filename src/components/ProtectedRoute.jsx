import { Navigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

export default function ProtectedRoute({ allowedRoles, children }) {
  const { authUser, profile, loading, isConfigured, isDemoMode } = useAuth();

  if (!isConfigured && !isDemoMode) {
    return <Navigate to="/login" replace />;
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-neutral-50 dark:bg-neutral-950">
        <div className="flex flex-col items-center gap-3 text-sm text-neutral-600 dark:text-neutral-300">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-neutral-300 border-t-red-600 dark:border-neutral-700" />
          <span>Verifying session...</span>
        </div>
      </div>
    );
  }

  if (!authUser || !profile) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(profile.role)) {
    const fallback =
      profile.role === 'woman' ? '/woman/dashboard' : '/caretaker/dashboard';
    return <Navigate to={fallback} replace />;
  }

  return children;
}
