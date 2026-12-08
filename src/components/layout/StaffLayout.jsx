import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  Boxes,
  ChefHat,
  ClipboardCheck,
  LayoutDashboard,
  LogOut,
  Menu,
  ShoppingBag,
  Truck,
  User,
  Users,
  X,
} from 'lucide-react';
import emblemImg from '../../assets/emblem.png';
import { useAuth } from '../../context/AuthContext';
import { fetchStaffNotifications } from '../../services/staffService';

const STAFF_NAV_ITEMS = [
  { to: '/staff/dashboard', label: 'Dashboard', icon: LayoutDashboard, anyPerms: ['staff_portal.access', 'dashboard.view'], end: true },
  { to: '/staff/tasks', label: 'My Tasks', icon: ClipboardCheck, anyPerms: ['tasks.view', 'tasks.manage'] },
  { to: '/staff/preparation', label: 'Kitchen Prep', icon: ChefHat, anyPerms: ['preparation.view', 'preparation.manage'] },
  { to: '/staff/orders', label: 'Orders', icon: ShoppingBag, anyPerms: ['orders.view', 'orders.manage'] },
  { to: '/staff/deliveries', label: 'Deliveries', icon: Truck, anyPerms: ['deliveries.view', 'deliveries.manage', 'deliveries.assign'] },
  { to: '/staff/inventory', label: 'Inventory', icon: Boxes, anyPerms: ['inventory.view', 'inventory.adjust'] },
  { to: '/staff/customers', label: 'Customers', icon: Users, anyPerms: ['customers.view'] },
  { to: '/staff/reports', label: 'Reports', icon: BarChart3, anyPerms: ['reports.operational.view', 'dashboard.view'] },
  { to: '/staff/notifications', label: 'Notifications', icon: Bell, anyPerms: ['notifications.view', 'staff_portal.access'] },
  { to: '/staff/activity', label: 'My Activity', icon: Activity, anyPerms: ['staff_activity.view_own', 'audit_logs.view'] },
  { to: '/staff/profile', label: 'My Profile', icon: User, anyPerms: ['staff_portal.access', 'dashboard.view'] },
];

const STAFF_ROUTE_TITLES = {
  '/staff/dashboard': 'Operations Dashboard',
  '/staff/tasks': 'Operational Tasks',
  '/staff/preparation': 'Bakery Preparation Queue',
  '/staff/orders': 'Order Processing',
  '/staff/deliveries': 'Delivery Operations',
  '/staff/inventory': 'Stock & Inventory',
  '/staff/customers': 'Customer Directory',
  '/staff/reports': 'Operational Reports',
  '/staff/notifications': 'Staff Notifications',
  '/staff/activity': 'My Operational Activity',
  '/staff/profile': 'Staff Profile & Access',
};

export function StaffLayout() {
  const { profile, staffRoles, hasPermission, isAuthorizedAdmin, signOut } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    let active = true;
    fetchStaffNotifications()
      .then((rows) => {
        if (active) setUnreadCount(rows.filter((n) => !n.is_read).length);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [location.pathname]);

  const visibleNav = STAFF_NAV_ITEMS.filter((item) =>
    item.anyPerms.some((perm) => hasPermission(perm))
  );

  const currentTitle =
    STAFF_ROUTE_TITLES[location.pathname] ||
    (location.pathname.startsWith('/staff/orders/') ? 'Order Details' : 'Staff Portal');

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  const navContent = (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-4 py-5 border-b border-gold-border/70">
        <div className="w-11 h-11 rounded-full overflow-hidden border border-gold/70 bg-midnight shrink-0">
          <img src={emblemImg} alt="Bite & Bliss emblem" className="w-full h-full object-cover scale-110" />
        </div>
        <div className="min-w-0">
          <p className="font-serif text-xl font-semibold text-gold-light leading-tight truncate">Bite &amp; Bliss</p>
          <p className="text-[11px] uppercase tracking-[0.18em] text-taupe">Staff Operations</p>
        </div>
      </div>

      <nav aria-label="Staff navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${
                  isActive
                    ? 'bg-gold/15 text-gold-light border border-gold/40 font-medium'
                    : 'text-cream hover:text-ivory hover:bg-raised border border-transparent'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}

        <div className="pt-4 mt-4 border-t border-gold-border/60 space-y-1">
          {isAuthorizedAdmin && (
            <NavLink
              to="/admin"
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-gold hover:bg-raised"
            >
              Switch to Admin Panel →
            </NavLink>
          )}
          <NavLink
            to="/"
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-cream hover:text-gold-light hover:bg-raised"
          >
            Customer Storefront →
          </NavLink>
        </div>
      </nav>

      <div className="p-4 border-t border-gold-border/70 bg-midnight/60">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-medium text-ivory truncate">{profile?.full_name || profile?.email || 'Staff Member'}</p>
            <p className="text-xs text-gold capitalize truncate">{staffRoles.join(', ').replace(/_/g, ' ')}</p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            aria-label="Sign out"
            className="p-2 rounded-lg text-cream hover:text-danger hover:bg-raised transition-colors"
            title="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-midnight text-ivory flex">
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-charcoal border-r border-gold-border/70">
        {navContent}
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div className="fixed inset-0 bg-black/75" onClick={() => setDrawerOpen(false)} aria-hidden="true" />
          <aside
            aria-label="Staff mobile drawer"
            className="relative z-50 w-72 max-w-[85vw] bg-charcoal border-r border-gold-border h-full flex flex-col"
          >
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close staff menu"
              className="absolute top-4 right-3 p-2 rounded text-cream hover:text-ivory"
            >
              <X className="w-5 h-5" />
            </button>
            {navContent}
          </aside>
        </div>
      )}

      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-midnight/95 backdrop-blur border-b border-gold-border/70 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open staff menu"
              className="lg:hidden p-2 rounded-lg border border-gold-border text-ivory hover:border-gold"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-[0.16em] text-taupe">Bite &amp; Bliss / Staff</p>
              <h1 className="font-serif text-2xl font-semibold text-ivory truncate leading-tight">{currentTitle}</h1>
            </div>
          </div>

          <NavLink
            to="/staff/notifications"
            aria-label={`Notifications (${unreadCount} unread)`}
            className="relative p-2.5 rounded-lg bg-charcoal border border-gold-border/80 text-cream hover:text-gold-light hover:border-gold transition-colors"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-gold text-midnight text-[10px] font-bold flex items-center justify-center tabular-nums">
                {unreadCount}
              </span>
            )}
          </NavLink>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
