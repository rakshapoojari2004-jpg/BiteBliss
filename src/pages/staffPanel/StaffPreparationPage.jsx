import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChefHat, Play } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  fetchStaffOrders,
  getCustomCakeSignedUrl,
  staffUpdateOrderStatus,
} from '../../services/staffService';
import { Button, EmptyState, ErrorBanner, LoadingState, StatusBadge } from '../../components/common/UI';
import { formatDate, getErrorMessage } from '../../utils/formatters';
import { ORDER_STATUS_META } from '../../utils/orderTransitions';

export function StaffPreparationPage() {
  const { hasPermission } = useAuth();
  const canManagePrep = hasPermission('preparation.manage') || hasPermission('orders.manage');
  const canViewOrders = hasPermission('orders.view');
  const toast = useToast();

  const [orders, setOrders] = useState([]);
  const [photoUrls, setPhotoUrls] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await fetchStaffOrders();
      const prepList = list.filter((o) => ['confirmed', 'preparing', 'ready'].includes(o.order_status));
      setOrders(prepList);

      const paths = [];
      prepList.forEach((o) => {
        (o.order_items || []).forEach((item) => {
          (item.customization_snapshot || []).forEach((c) => {
            if (c.storage_path) paths.push(c.storage_path);
          });
        });
      });
      if (paths.length > 0) {
        const entries = await Promise.all(paths.map(async (p) => [p, await getCustomCakeSignedUrl(p)]));
        setPhotoUrls(Object.fromEntries(entries));
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load kitchen preparation queue.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = 'Kitchen Preparation — Bite & Bliss Staff';
    load();
  }, [load]);

  const handleAdvance = async (orderId, nextStatus) => {
    setUpdatingId(orderId);
    try {
      await staffUpdateOrderStatus({
        orderId,
        newStatus: nextStatus,
        note: `Bakery preparation updated to ${nextStatus}`,
      });
      toast.success(`Order moved to ${nextStatus}.`);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setUpdatingId('');
    }
  };

  if (loading) return <LoadingState message="Loading kitchen preparation queue..." />;

  return (
    <div className="space-y-5">
      <div className="rounded-xl bg-charcoal border border-gold-border/70 p-4 text-xs text-cream">
        Kitchen queue displays confirmed, preparing, and ready orders sorted by scheduled date without exposing sensitive financial/admin data.
      </div>

      <ErrorBanner message={error} onRetry={load} />

      {orders.length === 0 ? (
        <EmptyState
          title="Preparation queue is clear"
          description="Confirmed orders awaiting baking and finishing will appear here."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {orders.map((order) => {
            const meta = ORDER_STATUS_META[order.order_status] || { label: order.order_status, tone: 'neutral' };
            return (
              <article key={order.id} className="rounded-xl bg-charcoal border border-gold-border/80 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gold-border/50 pb-3">
                  <div>
                    <h2 className="font-serif text-2xl text-gold-light flex items-center gap-2">
                      <ChefHat className="w-5 h-5 text-gold" />
                      {canViewOrders ? (
                        <Link to={`/staff/orders/${order.id}`} className="hover:underline">
                          {order.order_number}
                        </Link>
                      ) : (
                        order.order_number
                      )}
                    </h2>
                    <p className="text-xs text-taupe">
                      {order.scheduled_date ? formatDate(order.scheduled_date) : 'Standard'}{' '}
                      {order.delivery_slot?.slot_label ? `• ${order.delivery_slot.slot_label}` : ''} •{' '}
                      <span className="capitalize">{order.fulfilment_type}</span>
                    </p>
                  </div>
                  <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                </div>

                <div className="space-y-3 text-sm">
                  {(order.order_items || []).map((item) => (
                    <div key={item.id} className="rounded-lg bg-midnight border border-gold-border/50 p-3 space-y-1">
                      <p className="font-medium text-ivory">
                        {item.quantity} × {item.product_name_snapshot}
                      </p>
                      {item.variant_snapshot?.variant_name && (
                        <p className="text-xs text-cream">
                          Variant: {item.variant_snapshot.variant_name}
                          {item.variant_snapshot.is_eggless ? ' • EGGLESS' : ''}
                        </p>
                      )}
                      {Array.isArray(item.customization_snapshot) &&
                        item.customization_snapshot.map((c, idx) => (
                          <div key={idx} className="text-xs text-gold-light">
                            <span>
                              {c.option_label || c.option_key}: <strong>{c.value}</strong>
                            </span>
                            {c.storage_path && photoUrls[c.storage_path] && (
                              <img
                                src={photoUrls[c.storage_path]}
                                alt="Photo cake reference"
                                className="mt-2 w-28 h-28 rounded object-cover border border-gold"
                              />
                            )}
                          </div>
                        ))}
                    </div>
                  ))}
                  {order.customer_notes && (
                    <p className="text-xs text-warning bg-warning/10 border border-warning/30 rounded p-2.5">
                      Customer Note: {order.customer_notes}
                    </p>
                  )}
                </div>

                {canManagePrep && (
                  <div className="flex flex-wrap gap-2 pt-2">
                    {order.order_status === 'confirmed' && (
                      <Button
                        size="sm"
                        loading={updatingId === order.id}
                        onClick={() => handleAdvance(order.id, 'preparing')}
                      >
                        <Play className="w-3.5 h-3.5" /> Start Preparing
                      </Button>
                    )}
                    {order.order_status === 'preparing' && (
                      <Button
                        size="sm"
                        loading={updatingId === order.id}
                        onClick={() => handleAdvance(order.id, 'ready')}
                      >
                        <Check className="w-3.5 h-3.5" /> Mark Ready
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
