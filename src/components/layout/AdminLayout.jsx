import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  FolderTree,
  CakeSlice,
  Truck,
  Boxes,
  Percent,
  TicketPercent,
  ShoppingBag,
  CreditCard,
  Users,
  ShieldCheck,
  Image as ImageIcon,
  MapPin,
  Settings,
  Bell,
  History,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import emblemImg from '../../assets/emblem.png';
import { useAuth } from '../../context/AuthContext';
import { fetchNotifications } from '../../services/operationsService';

const NAV_GROUPS = [
  {
    label: 'Overview',
    items: [
      { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, perm: 'dashboard.view', end: true },
      { to: '/admin/notifications', label: 'Notifications', icon: Bell, perm: 'notifications.view' },
    ],
  },
  {
    label: 'Patisserie Catalogue',
    items: [
      { to: '/admin/categories', label: 'Categories', icon: FolderTree, perm: 'categories.view' },
      { to: '/admin/products', label: 'Products', icon: CakeSlice, perm: 'products.view' },
      { to: '/admin/inventory', label: 'Inventory', icon: Boxes, perm: 'inventory.view' },
      { to: '/admin/suppliers', label: 'Suppliers', icon: Truck, perm: 'suppliers.view' },
    ],
  },
  {
    label: 'Commerce & Fulfilment',
    items: [
      { to: '/admin/orders', label: 'Orders', icon: ShoppingBag, perm: 'orders.view' },
      { to: '/admin/payments', label: 'Payments & Refunds', icon: CreditCard, perm: 'orders.view' },
      { to: '/admin/customers', label: 'Customers', icon: Users, perm: 'customers.view' },
      { to: '/admin/coupons', label: 'Coupons', icon: TicketPercent, perm: 'coupons.view' },
      { to: '/admin/delivery', label: 'Delivery & Pickup', icon: MapPin, perm: 'delivery.view' },
      { to: '/admin/banners', label: 'Banners', icon: ImageIcon, perm: 'banners.view' },
    ],
  },
  {
    label: 'Administration',
    items: [
      { to: '/admin/taxes', label: 'GST & Taxes', icon: Percent, perm: 'settings.view' },
      { to: '/admin/settings', label: 'Brand & Store', icon: Settings, perm: 'settings.view' },
      { to: '/admin/staff', label: 'Staff & Roles', icon: ShieldCheck, perm: 'staff.view' },
      { to: '/admin/audit-logs', label: 'Audit Logs', icon: History, perm: 'audit_logs.view' },
    ],
  },
];

const ROUTE_TITLES = {
  '/admin': 'Dashboard',
  '/admin/categories': 'Categories & Subcategories',
  '/admin/products': 'Products',
  '/admin/products/new': 'Add Product',
  '/admin/inventory': 'Inventory & Stock History',
  '/admin/suppliers': 'Bakery Suppliers',
  '/admin/orders': 'Order Management',
  '/admin/payments': 'Payments, Refunds & Webhooks',
  '/admin/customers': 'Customers',
  '/admin/coupons': 'Coupons & Promotions',
  '/admin/delivery': 'Delivery Zones & Slots',
  '/admin/banners': 'Promotional Banners',
  '/admin/taxes': 'GST & Tax Configuration',
  '/admin/settings': 'Brand & Business Settings',
  '/admin/staff': 'Staff & Role Management',
  '/admin/notifications': 'Notifications',
  '/admin/audit-logs': 'Activity & Audit Logs',
};

export function AdminLayout() {
  const { profile, roles, hasPermission, signOut } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    let active = true;
    fetchNotifications()
      .then((rows) => {
        if (active) setUnreadCount(rows.filter((n) => !n.is_read).length);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [location.pathname]);

  const currentTitle =
    ROUTE_TITLES[location.pathname] ||
    (location.pathname.startsWith('/admin/products/') ? 'Edit Product' : '') ||
    (location.pathname.startsWith('/admin/orders/') ? 'Order Details' : 'Admin Atelier');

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
          <p className="text-[11px] uppercase tracking-[0.18em] text-taupe">Admin Atelier</p>
        </div>
      </div>

      <nav aria-label="Admin navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter((item) => hasPermission(item.perm));
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.label}>
              <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-taupe">
                {group.label}
              </p>
              <ul className="space-y-1">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.to}>
                      <NavLink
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
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
        <div className="pt-2 border-t border-gold-border/60 space-y-1">
          <NavLink
            to="/staff/dashboard"
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-gold hover:bg-raised"
          >
            Open Staff Portal →
          </NavLink>
          <NavLink
            to="/"
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-cream hover:text-gold-light hover:bg-raised"
          >
            View Customer Storefront →
          </NavLink>
        </div>
      </nav>

      <div className="p-4 border-t border-gold-border/70 bg-midnight/60">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-medium text-ivory truncate">{profile?.full_name || profile?.email || 'Admin User'}</p>
            <p className="text-xs text-gold capitalize truncate">{roles.join(', ') || 'Staff'}</p>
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
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-charcoal border-r border-gold-border/70">
        {navContent}
      </aside>

      {/* Mobile Navigation Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/75"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside
            aria-label="Mobile navigation drawer"
            className="relative z-50 w-72 max-w-[85vw] bg-charcoal border-r border-gold-border h-full flex flex-col"
          >
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close navigation menu"
              className="absolute top-4 right-3 p-2 rounded text-cream hover:text-ivory"
            >
              <X className="w-5 h-5" />
            </button>
            {navContent}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-midnight/95 backdrop-blur border-b border-gold-border/70 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg border border-gold-border text-ivory hover:border-gold"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-[0.16em] text-taupe">
                Bite &amp; Bliss / Admin
              </p>
              <h1 className="font-serif text-2xl font-semibold text-ivory truncate leading-tight">
                {currentTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {hasPermission('notifications.view') && (
              <NavLink
                to="/admin/notifications"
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
            )}
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
