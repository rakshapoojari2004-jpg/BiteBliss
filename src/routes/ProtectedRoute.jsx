import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { LoadingState } from '../components/common/UI';

export function ProtectedAdminRoute({ requiredPermission = null }) {
  const { loading, isAuthenticated, isAuthorizedAdmin, hasPermission } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-midnight flex items-center justify-center">
        <LoadingState message="Verifying Bite & Bliss session..." />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (!isAuthorizedAdmin) {
    return <Navigate to="/unauthorized" replace />;
  }

  if (requiredPermission && !hasPermission(requiredPermission)) {
    return <Navigate to="/unauthorized" replace />;
  }

  return <Outlet />;
}

export function ProtectedCustomerRoute() {
  const { loading, isAuthenticated, isActive } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <LoadingState message="Loading your Bite & Bliss account..." />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!isActive) {
    return <Navigate to="/unauthorized" replace />;
  }

  return <Outlet />;
}

export function ProtectedStaffRoute({ requiredPermission = null, requiredAnyPermissions = null }) {
  const { loading, isAuthenticated, isAuthorizedStaff, hasPermission } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-midnight flex items-center justify-center">
        <LoadingState message="Verifying Bite & Bliss staff access..." />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/staff/login" state={{ from: location }} replace />;
  }

  if (!isAuthorizedStaff) {
    return <Navigate to="/unauthorized" replace />;
  }

  if (requiredPermission && !hasPermission(requiredPermission)) {
    return <Navigate to="/unauthorized" replace />;
  }

  if (
    Array.isArray(requiredAnyPermissions) &&
    requiredAnyPermissions.length > 0 &&
    !requiredAnyPermissions.some((p) => hasPermission(p))
  ) {
    return <Navigate to="/unauthorized" replace />;
  }

  return <Outlet />;
}
