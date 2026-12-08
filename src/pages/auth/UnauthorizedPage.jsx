import { ShieldAlert } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/common/UI';

export function UnauthorizedPage() {
  const { profile, roles, isActive, isAuthenticated, isAuthorizedAdmin, isAuthorizedStaff, signOut } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await signOut();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-midnight flex items-center justify-center px-4">
      <div className="max-w-md w-full rounded-2xl bg-charcoal border border-danger/40 p-8 text-center space-y-4">
        <ShieldAlert className="w-11 h-11 text-danger mx-auto" aria-hidden="true" />
        <h1 className="font-serif text-3xl text-ivory">Access Restricted</h1>
        <p className="text-sm text-cream leading-relaxed">
          {!isActive
            ? 'Your account is currently deactivated. Contact an administrator to restore access.'
            : `Signed in as ${profile?.email || 'user'} (roles: ${roles.join(', ') || 'customer'}). You can return to the areas available to your account below.`}
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Button variant="secondary" onClick={() => navigate('/')}>
            Customer Storefront
          </Button>
          {isAuthenticated && isActive && (
            <Button variant="secondary" onClick={() => navigate('/account')}>
              My Account
            </Button>
          )}
          {isAuthorizedStaff && (
            <Button variant="secondary" onClick={() => navigate('/staff/dashboard')}>
              Staff Portal
            </Button>
          )}
          {isAuthorizedAdmin && (
            <Button variant="secondary" onClick={() => navigate('/admin')}>
              Admin Dashboard
            </Button>
          )}
          <Button variant="danger" onClick={handleLogout}>
            Sign Out
          </Button>
        </div>
      </div>
    </div>
  );
}
