import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Boxes, ChefHat, ClipboardCheck, ShoppingBag, Truck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { fetchInventoryItems } from '../../services/inventoryService';
import { fetchStaffNotifications, fetchStaffOrders, fetchStaffTasks } from '../../services/staffService';
import { Card, EmptyState, ErrorBanner, LoadingState, StatusBadge } from '../../components/common/UI';
import { formatDate, getErrorMessage } from '../../utils/formatters';
import { ORDER_STATUS_META } from '../../utils/orderTransitions';

export function StaffDashboardPage() {
  const { profile, staffRoles, permissions, hasPermission } = useAuth();
  const canPrep = hasPermission('preparation.view');
  const canOrders = hasPermission('orders.view');
  const canDeliveries = hasPermission('deliveries.view');
  const canInventory = hasPermission('inventory.view');
  const canTasks = hasPermission('tasks.view');

  const [orders, setOrders] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ords, tks, inv, notifs] = await Promise.all([
        canOrders || canPrep || canDeliveries ? fetchStaffOrders().catch(() => []) : Promise.resolve([]),
        canTasks ? fetchStaffTasks().catch(() => []) : Promise.resolve([]),
        canInventory ? fetchInventoryItems().catch(() => []) : Promise.resolve([]),
        fetchStaffNotifications().catch(() => []),
      ]);
      setOrders(ords);
      setTasks(tks);
      setInventory(inv);
      setNotifications(notifs);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load staff dashboard.'));
    } finally {
      setLoading(false);
    }
  }, [canOrders, canPrep, canDeliveries, canTasks, canInventory]);

  useEffect(() => {
    document.title = 'Staff Dashboard — Bite & Bliss';
    load();
  }, [load]);

  if (loading) return <LoadingState message="Loading Bite & Bliss staff operations..." />;

  const prepQueue = orders.filter((o) => ['confirmed', 'preparing'].includes(o.order_status));
  const deliveryQueue = orders.filter(
    (o) =>
      o.fulfilment_type === 'delivery' &&
      ['ready', 'out_for_delivery'].includes(o.order_status) &&
      (canOrders || o.assigned_staff_id === profile?.id)
  );
  const openTasks = tasks.filter((t) => ['pending', 'in_progress'].includes(t.status));
  const lowStockCount = inventory.filter((i) => i.track_inventory && i.available_quantity <= i.low_stock_threshold).length;
  const unreadAlerts = notifications.filter((n) => !n.is_read).length;

  return (
    <div className="space-y-6">
      <div className="rounded-xl bg-charcoal border border-gold-border/70 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-gold font-semibold">
            Role: {staffRoles.join(', ').replace(/_/g, ' ')}
          </p>
          <h2 className="font-serif text-3xl text-ivory mt-1">
            Welcome, {profile?.full_name || profile?.email}
          </h2>
        </div>
        <p className="text-xs text-taupe">
          Modules shown reflect your assigned operational permissions.
        </p>
      </div>

      <ErrorBanner message={error} onRetry={load} />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {canTasks && (
          <Link to="/staff/tasks" className="rounded-xl bg-charcoal border border-gold-border/80 hover:border-gold p-5 transition-colors">
            <ClipboardCheck className="w-5 h-5 text-gold mb-2" />
            <p className="text-xs uppercase tracking-wider text-taupe">Open Tasks</p>
            <p className="font-serif text-3xl font-semibold text-ivory mt-1 tabular-nums">{openTasks.length}</p>
          </Link>
        )}

        {canPrep && (
          <Link to="/staff/preparation" className="rounded-xl bg-charcoal border border-gold-border/80 hover:border-gold p-5 transition-colors">
            <ChefHat className="w-5 h-5 text-gold mb-2" />
            <p className="text-xs uppercase tracking-wider text-taupe">Kitchen Prep Queue</p>
            <p className="font-serif text-3xl font-semibold text-ivory mt-1 tabular-nums">{prepQueue.length}</p>
          </Link>
        )}

        {canDeliveries && (
          <Link to="/staff/deliveries" className="rounded-xl bg-charcoal border border-gold-border/80 hover:border-gold p-5 transition-colors">
            <Truck className="w-5 h-5 text-gold mb-2" />
            <p className="text-xs uppercase tracking-wider text-taupe">Active Deliveries</p>
            <p className="font-serif text-3xl font-semibold text-ivory mt-1 tabular-nums">{deliveryQueue.length}</p>
          </Link>
        )}

        {canInventory && (
          <Link to="/staff/inventory" className="rounded-xl bg-charcoal border border-gold-border/80 hover:border-gold p-5 transition-colors">
            <Boxes className="w-5 h-5 text-gold mb-2" />
            <p className="text-xs uppercase tracking-wider text-taupe">Low / Out Stock</p>
            <p className="font-serif text-3xl font-semibold text-ivory mt-1 tabular-nums">{lowStockCount}</p>
          </Link>
        )}

        <Link to="/staff/notifications" className="rounded-xl bg-charcoal border border-gold-border/80 hover:border-gold p-5 transition-colors">
          <Bell className="w-5 h-5 text-gold mb-2" />
          <p className="text-xs uppercase tracking-wider text-taupe">Unread Alerts</p>
          <p className="font-serif text-3xl font-semibold text-ivory mt-1 tabular-nums">{unreadAlerts}</p>
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {canTasks && (
          <Card
            title="Priority Tasks"
            action={
              <Link to="/staff/tasks" className="text-xs text-gold-light hover:underline">
                View All Tasks →
              </Link>
            }
          >
            {openTasks.length === 0 ? (
              <EmptyState title="No pending tasks" description="Assigned operational tasks will appear here." />
            ) : (
              <ul className="divide-y divide-gold-border/50 text-sm">
                {openTasks.slice(0, 5).map((t) => (
                  <li key={t.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-medium text-ivory">{t.title}</p>
                      <p className="text-xs text-taupe capitalize">
                        {t.task_type} • Priority: {t.priority}
                      </p>
                    </div>
                    <StatusBadge tone={t.status === 'in_progress' ? 'gold' : 'neutral'}>
                      {t.status.replace(/_/g, ' ')}
                    </StatusBadge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        {(canOrders || canPrep || canDeliveries) && (
          <Card
            title="Operational Queue"
            action={
              <Link
                to={canOrders ? '/staff/orders' : canPrep ? '/staff/preparation' : '/staff/deliveries'}
                className="text-xs text-gold-light hover:underline"
              >
                Open Queue →
              </Link>
            }
          >
            {orders.length === 0 ? (
              <EmptyState title="No active orders in queue" description="Relevant orders will appear here automatically." />
            ) : (
              <ul className="divide-y divide-gold-border/50 text-sm">
                {orders.slice(0, 6).map((o) => {
                  const meta = ORDER_STATUS_META[o.order_status] || { label: o.order_status, tone: 'neutral' };
                  return (
                    <li key={o.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ShoppingBag className="w-4 h-4 text-gold shrink-0" />
                        <div className="min-w-0">
                          <Link
                            to={canOrders ? `/staff/orders/${o.id}` : canPrep ? '/staff/preparation' : '/staff/deliveries'}
                            className="font-medium text-gold-light hover:underline"
                          >
                            {o.order_number}
                          </Link>
                          <p className="text-xs text-taupe truncate">
                            {o.scheduled_date ? formatDate(o.scheduled_date) : 'Unscheduled'} • {o.fulfilment_type}
                          </p>
                        </div>
                      </div>
                      <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}
