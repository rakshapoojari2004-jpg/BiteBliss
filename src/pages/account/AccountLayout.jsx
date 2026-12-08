import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Heart, LayoutDashboard, LogOut, MapPin, ShoppingBag, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const ACCOUNT_LINKS = [
  { to: '/account', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/account/profile', label: 'Profile & Security', icon: User },
  { to: '/account/addresses', label: 'Saved Addresses', icon: MapPin },
  { to: '/account/orders', label: 'Order History', icon: ShoppingBag },
  { to: '/wishlist', label: 'Wishlist', icon: Heart },
];

export function AccountLayout() {
  const { profile, customerProfile, isAuthorizedAdmin, isAuthorizedStaff, signOut } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await signOut();
    navigate('/');
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <aside className="lg:col-span-3 rounded-xl bg-charcoal border border-gold-border/80 p-5 space-y-5 shadow-panel">
          <div className="pb-4 border-b border-gold-border/60">
            <p className="text-[11px] uppercase tracking-[0.18em] text-gold font-semibold">My Account</p>
            <p className="font-serif text-2xl text-ivory mt-1 truncate">
              {customerProfile?.full_name || profile?.full_name || 'Guest'}
            </p>
            <p className="text-xs text-taupe truncate">{profile?.email}</p>
          </div>

          <nav aria-label="Account navigation" className="space-y-1">
            {ACCOUNT_LINKS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm transition-colors ${
                      isActive
                        ? 'bg-gold/15 text-gold-light border border-gold/40 font-medium'
                        : 'text-cream hover:text-ivory hover:bg-raised border border-transparent'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}

            {isAuthorizedStaff && (
              <NavLink
                to="/staff/dashboard"
                className="flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm text-cream hover:text-gold-light hover:bg-raised border border-transparent"
              >
                Staff portal
              </NavLink>
            )}
            {isAuthorizedAdmin && (
              <NavLink
                to="/admin"
                className="flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm text-gold-light hover:bg-raised border border-transparent"
              >
                Admin panel
              </NavLink>
            )}

            <button
              type="button"
              onClick={handleLogout}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm text-danger hover:bg-danger/10 transition-colors mt-2"
            >
              <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </nav>
        </aside>

        <div className="lg:col-span-9 min-w-0 space-y-5">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
