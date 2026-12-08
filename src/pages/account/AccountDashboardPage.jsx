import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Heart, MapPin, ShoppingBag } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import { useWishlist } from '../../context/WishlistContext';
import { fetchMyAddresses, fetchMyOrders } from '../../services/customerService';
import { Card, EmptyState, LoadingState, StatusBadge } from '../../components/common/UI';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { ORDER_STATUS_META } from '../../utils/orderTransitions';

export function AccountDashboardPage() {
  const { customerProfile, profile } = useAuth();
  const { settings } = useStore();
  const { wishlistIds } = useWishlist();
  const [orders, setOrders] = useState([]);
  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);
  const symbol = settings?.currency_symbol || '₹';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [ords, addrs] = await Promise.all([
        fetchMyOrders({
          customerId: customerProfile?.id || null,
          userEmail: profile?.email || null,
          userId: profile?.id || null,
        }),
        fetchMyAddresses(customerProfile?.id || null, profile?.id || null),
      ]);
      setOrders(ords);
      setAddresses(addrs);
    } catch {
      // Handled gracefully
    } finally {
      setLoading(false);
    }
  }, [customerProfile?.id, profile?.email, profile?.id]);

  useEffect(() => {
    document.title = `My Account — ${settings?.store_name || 'Bite & Bliss'}`;
    load();
  }, [load, settings?.store_name]);

  if (loading) return <LoadingState message="Loading your account overview..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-ivory">
          Welcome, {customerProfile?.full_name || profile?.full_name || 'Valued Guest'}
        </h1>
        <p className="text-sm text-cream mt-1">Manage your orders, delivery addresses, and personal preferences.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Link to="/account/orders" className="rounded-xl bg-charcoal border border-gold-border/80 hover:border-gold p-5 transition-colors">
          <ShoppingBag className="w-5 h-5 text-gold mb-2" />
          <p className="text-xs uppercase tracking-wider text-taupe">Total Orders</p>
          <p className="font-serif text-3xl font-semibold text-ivory mt-1 tabular-nums">{orders.length}</p>
        </Link>

        <Link to="/account/addresses" className="rounded-xl bg-charcoal border border-gold-border/80 hover:border-gold p-5 transition-colors">
          <MapPin className="w-5 h-5 text-gold mb-2" />
          <p className="text-xs uppercase tracking-wider text-taupe">Saved Addresses</p>
          <p className="font-serif text-3xl font-semibold text-ivory mt-1 tabular-nums">{addresses.length}</p>
        </Link>

        <Link to="/wishlist" className="rounded-xl bg-charcoal border border-gold-border/80 hover:border-gold p-5 transition-colors">
          <Heart className="w-5 h-5 text-gold mb-2" />
          <p className="text-xs uppercase tracking-wider text-taupe">Wishlist Items</p>
          <p className="font-serif text-3xl font-semibold text-ivory mt-1 tabular-nums">{wishlistIds.length}</p>
        </Link>
      </div>

      <Card
        title="Recent Orders"
        action={
          <Link to="/account/orders" className="text-xs text-gold-light hover:underline inline-flex items-center gap-1">
            View All <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        }
      >
        {orders.length === 0 ? (
          <EmptyState
            title="No orders yet"
            description="Your Bite & Bliss orders and tracking status will appear here once you place an order."
            action={
              <Link to="/shop" className="inline-flex items-center h-10 px-5 rounded-[5px] bg-gold text-midnight text-xs font-semibold">
                Explore Patisserie Menu
              </Link>
            }
          />
        ) : (
          <div className="divide-y divide-gold-border/50">
            {orders.slice(0, 5).map((o) => {
              const meta = ORDER_STATUS_META[o.order_status] || { label: o.order_status, tone: 'neutral' };
              return (
                <div key={o.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <Link to={`/account/orders/${o.id}`} className="font-medium text-gold-light hover:underline">
                      {o.order_number}
                    </Link>
                    <p className="text-xs text-taupe">
                      {formatDate(o.created_at)} • {o.fulfilment_type}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                    <span className="text-sm font-semibold text-ivory tabular-nums">
                      {formatCurrency(o.total_amount, symbol)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
