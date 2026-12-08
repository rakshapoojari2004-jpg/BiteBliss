import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, ShoppingBag } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import { fetchMyOrders } from '../../services/customerService';
import { Button, EmptyState, ErrorBanner, LoadingState, StatusBadge } from '../../components/common/UI';
import { formatCurrency, formatDateTime, getErrorMessage } from '../../utils/formatters';
import { ORDER_STATUS_META } from '../../utils/orderTransitions';

export function AccountOrdersPage() {
  const { customerProfile, profile } = useAuth();
  const { settings } = useStore();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const symbol = settings?.currency_symbol || '₹';

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setOrders(
        await fetchMyOrders({
          customerId: customerProfile?.id || null,
          userEmail: profile?.email || null,
          userId: profile?.id || null,
        })
      );
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load your order history.'));
    } finally {
      setLoading(false);
    }
  }, [customerProfile?.id, profile?.email, profile?.id]);

  useEffect(() => {
    document.title = `Order History — ${settings?.store_name || 'Bite & Bliss'}`;
    load();
  }, [load, settings?.store_name]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-ivory">Order History</h1>
        <p className="text-sm text-cream mt-1">Track live preparation, delivery status, and past receipts.</p>
      </div>

      <ErrorBanner message={error} onRetry={load} />

      {loading ? (
        <LoadingState message="Loading your orders..." />
      ) : orders.length === 0 ? (
        <EmptyState
          title="No orders placed yet"
          description="Once you place an order, you can track every step from kitchen preparation to delivery."
          action={
            <Link to="/shop">
              <Button>
                <ShoppingBag className="w-4 h-4" /> Explore Desserts
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const meta = ORDER_STATUS_META[order.order_status] || { label: order.order_status, tone: 'neutral' };
            return (
              <div
                key={order.id}
                className="rounded-xl bg-charcoal border border-gold-border/80 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Link to={`/account/orders/${order.id}`} className="font-serif text-2xl text-gold-light hover:underline">
                      {order.order_number}
                    </Link>
                    <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                    <StatusBadge tone="neutral">{String(order.payment_status).replace(/_/g, ' ')}</StatusBadge>
                  </div>
                  <p className="text-xs text-taupe">
                    Placed {formatDateTime(order.created_at)} • Fulfilment: <span className="capitalize text-cream">{order.fulfilment_type}</span>
                  </p>
                  <p className="text-xs text-cream">
                    {(order.order_items || []).map((i) => `${i.quantity}× ${i.product_name_snapshot}`).join(', ')}
                  </p>
                </div>

                <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                  <span className="text-lg font-semibold text-gold-light tabular-nums">
                    {formatCurrency(order.total_amount, symbol)}
                  </span>
                  <Link to={`/account/orders/${order.id}`}>
                    <Button variant="secondary" size="sm">
                      <Eye className="w-4 h-4" /> View &amp; Track
                    </Button>
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
