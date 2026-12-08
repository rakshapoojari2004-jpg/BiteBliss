import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, MapPin, Phone, Truck, XCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  fetchStaffOrders,
  staffCollectCodPayment,
  staffUpdateOrderStatus,
} from '../../services/staffService';
import { Button, EmptyState, ErrorBanner, LoadingState, StatusBadge } from '../../components/common/UI';
import { formatCurrency, formatDate, getErrorMessage } from '../../utils/formatters';
import { ORDER_STATUS_META } from '../../utils/orderTransitions';

export function StaffDeliveriesPage() {
  const { profile, hasPermission } = useAuth();
  const canManageDeliveries = hasPermission('deliveries.manage') || hasPermission('orders.manage');
  const canViewAll = hasPermission('orders.view') || hasPermission('deliveries.assign');
  const toast = useToast();

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await fetchStaffOrders({ fulfilment: 'delivery' });
      const filtered = canViewAll
        ? list.filter((o) => ['ready', 'out_for_delivery', 'completed', 'delivery_failed'].includes(o.order_status))
        : list.filter((o) => o.assigned_staff_id === profile?.id);
      setOrders(filtered);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load deliveries.'));
    } finally {
      setLoading(false);
    }
  }, [canViewAll, profile?.id]);

  useEffect(() => {
    document.title = 'Deliveries — Bite & Bliss Staff';
    load();
  }, [load]);

  const handleStatus = async (orderId, nextStatus) => {
    setBusyId(orderId);
    try {
      await staffUpdateOrderStatus({ orderId, newStatus: nextStatus, note: `Delivery status: ${nextStatus}` });
      toast.success(`Delivery updated to ${nextStatus.replace(/_/g, ' ')}.`);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusyId('');
    }
  };

  const handleCod = async (orderId) => {
    setBusyId(orderId);
    try {
      await staffCollectCodPayment({ orderId });
      toast.success('Cash on Delivery collected.');
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusyId('');
    }
  };

  if (loading) return <LoadingState message="Loading delivery assignments..." />;

  return (
    <div className="space-y-5">
      <ErrorBanner message={error} onRetry={load} />

      {orders.length === 0 ? (
        <EmptyState
          title="No deliveries assigned"
          description="Assigned delivery orders and scheduled dispatch windows will appear here."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {orders.map((order) => {
            const meta = ORDER_STATUS_META[order.order_status] || { label: order.order_status, tone: 'neutral' };
            const addr = order.delivery_address_snapshot || {};
            const isMine = order.assigned_staff_id === profile?.id || hasPermission('orders.manage');

            return (
              <article key={order.id} className="rounded-xl bg-charcoal border border-gold-border/80 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gold-border/50 pb-3">
                  <div>
                    <h2 className="font-serif text-2xl text-gold-light flex items-center gap-2">
                      <Truck className="w-5 h-5 text-gold" />
                      {canViewAll ? (
                        <Link to={`/staff/orders/${order.id}`} className="hover:underline">
                          {order.order_number}
                        </Link>
                      ) : (
                        order.order_number
                      )}
                    </h2>
                    <p className="text-xs text-taupe">
                      {order.scheduled_date ? formatDate(order.scheduled_date) : 'Standard'}{' '}
                      {order.delivery_slot?.slot_label ? `• ${order.delivery_slot.slot_label}` : ''}
                    </p>
                  </div>
                  <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                </div>

                <div className="space-y-2 text-sm">
                  <p className="font-medium text-ivory">{addr.recipient_name || order.customer_name_snapshot}</p>
                  {(addr.phone || order.customer_phone_snapshot) && (
                    <p className="text-xs text-gold-light flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5" />
                      <a href={`tel:${addr.phone || order.customer_phone_snapshot}`} className="hover:underline">
                        {addr.phone || order.customer_phone_snapshot}
                      </a>
                    </p>
                  )}
                  <p className="text-xs text-cream flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-gold mt-0.5 shrink-0" />
                    <span>
                      {[addr.address_line_1, addr.address_line_2, addr.landmark, addr.city, addr.state, addr.postal_code]
                        .filter(Boolean)
                        .join(', ')}
                    </span>
                  </p>
                  <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-taupe">
                      Payment: <strong className="text-ivory uppercase">{order.payment_method}</strong> (
                      {order.payment_status.replace(/_/g, ' ')})
                    </span>
                    <span className="text-sm font-semibold text-gold-light tabular-nums">
                      {formatCurrency(order.total_amount)}
                    </span>
                  </div>
                </div>

                {canManageDeliveries && isMine && (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-gold-border/50">
                    {order.order_status === 'ready' && (
                      <Button size="sm" loading={busyId === order.id} onClick={() => handleStatus(order.id, 'out_for_delivery')}>
                        <Truck className="w-3.5 h-3.5" /> Start Delivery
                      </Button>
                    )}
                    {order.order_status === 'out_for_delivery' && (
                      <>
                        <Button size="sm" loading={busyId === order.id} onClick={() => handleStatus(order.id, 'completed')}>
                          <CheckCircle2 className="w-3.5 h-3.5" /> Mark Delivered
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          loading={busyId === order.id}
                          onClick={() => handleStatus(order.id, 'delivery_failed')}
                        >
                          <XCircle className="w-3.5 h-3.5" /> Delivery Failed
                        </Button>
                      </>
                    )}
                    {order.payment_method === 'cod' && order.payment_status === 'cod_pending' && (
                      <Button size="sm" variant="secondary" loading={busyId === order.id} onClick={() => handleCod(order.id)}>
                        Confirm COD Collected
                      </Button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
