import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CheckCircle2, Copy, PackageCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import { useToast } from '../../context/ToastContext';
import { Button, Card, EmptyState, StatusBadge } from '../../components/common/UI';
import { formatCurrency } from '../../utils/formatters';

export function OrderConfirmationPage() {
  const location = useLocation();
  const { isAuthenticated, isAuthorizedAdmin, isAuthorizedStaff } = useAuth();
  const { settings } = useStore();
  const toast = useToast();
  const result = location.state?.orderResult || null;
  const symbol = settings?.currency_symbol || '₹';

  useEffect(() => {
    document.title = `Order Confirmation — ${settings?.store_name || 'Bite & Bliss'}`;
  }, [settings?.store_name]);

  if (!result) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16">
        <EmptyState
          title="No recent order found"
          description="View your placed orders from your account or track an order using its order number."
          action={
            <div className="flex gap-3">
              <Link to="/track-order" className="inline-flex items-center h-10 px-4 rounded-[5px] border border-gold-border text-sm text-ivory">
                Track Order
              </Link>
              <Link to="/shop" className="inline-flex items-center h-10 px-4 rounded-[5px] bg-gold text-midnight text-sm font-semibold">
                Continue Shopping
              </Link>
            </div>
          }
        />
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
      <Card className="text-center space-y-6">
        <div className="flex flex-col items-center space-y-3 pt-2">
          <div className="w-16 h-16 rounded-full bg-success/15 border border-success/40 flex items-center justify-center text-success">
            <CheckCircle2 className="w-9 h-9" />
          </div>
          <p className="text-[11px] uppercase tracking-[0.2em] text-gold font-semibold">Order Received</p>
          <h1 className="font-serif text-4xl font-semibold text-ivory">Thank You for Your Order!</h1>
          <p className="text-sm text-cream max-w-md">
            Your Bite &amp; Bliss order has been placed and queued for patisserie confirmation.
          </p>
        </div>

        <div className="rounded-xl bg-midnight border border-gold-border/80 p-5 text-left space-y-3 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-taupe">Order Number</span>
            <span className="font-semibold text-gold-light text-base tracking-wider">{result.order_number}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-taupe">Order Status</span>
            <StatusBadge tone="gold">{String(result.order_status || 'placed').toUpperCase()}</StatusBadge>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-taupe">Payment Status</span>
            <span className="text-ivory capitalize">{String(result.payment_status || 'pending').replace(/_/g, ' ')}</span>
          </div>
          {result.payment_reference && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-taupe">Payment Reference</span>
              <code className="text-xs text-gold-light">{result.payment_reference}</code>
            </div>
          )}
          {result.invoice_number && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-taupe">Invoice / Receipt Number</span>
              <code className="text-xs text-ivory">{result.invoice_number}</code>
            </div>
          )}
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-gold-border/50">
            <span className="text-cream font-medium">Order Total</span>
            <span className="text-lg font-semibold text-gold-light tabular-nums">
              {formatCurrency(result.total_amount, symbol)}
            </span>
          </div>
        </div>

        {result.guest_lookup_token && (!isAuthenticated || result.isDemoOrder) && (
          <div className="rounded-xl bg-raised border border-gold/40 p-4 text-left space-y-2 text-xs">
            <p className="font-semibold text-gold-light">Save Your Order Tracking Token</p>
            <p className="text-cream">Use your Order Number and this secure token on the Track Order page anytime:</p>
            <div className="flex items-center justify-between gap-2 rounded bg-midnight border border-gold-border px-3 py-2">
              <code className="text-ivory break-all">{result.guest_lookup_token}</code>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(result.guest_lookup_token);
                  toast.success('Tracking token copied.');
                }}
                className="text-gold-light hover:underline inline-flex items-center gap-1 shrink-0"
              >
                <Copy className="w-3.5 h-3.5" /> Copy
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap justify-center gap-3 pt-2">
          {result.isDirectPhase1Order && (isAuthorizedAdmin || isAuthorizedStaff) ? (
            <Link to={isAuthorizedAdmin ? `/admin/orders/${result.order_id}` : `/staff/orders/${result.order_id}`}>
              <Button>
                <PackageCheck className="w-4 h-4" /> View Order in Operations
              </Button>
            </Link>
          ) : isAuthenticated && !result.isDemoOrder && result.order_id ? (
            <Link to={`/account/orders/${result.order_id}`}>
              <Button>
                <PackageCheck className="w-4 h-4" /> View &amp; Track Order
              </Button>
            </Link>
          ) : (
            <Link to={`/track-order?order=${encodeURIComponent(result.order_number)}&token=${encodeURIComponent(result.guest_lookup_token || '')}`}>
              <Button>
                <PackageCheck className="w-4 h-4" /> Track Order Status
              </Button>
            </Link>
          )}
          <Link to="/shop">
            <Button variant="secondary">Continue Shopping</Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
