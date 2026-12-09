import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PackageSearch } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { fetchGuestOrderReceipt } from '../../services/customerService';
import { Button, Card, ErrorBanner, StatusBadge } from '../../components/common/UI';
import { FormField, Input } from '../../components/forms/FormControls';
import { formatCurrency, formatDateTime, getErrorMessage } from '../../utils/formatters';
import { ORDER_STATUS_META } from '../../utils/orderTransitions';

export function TrackOrderPage() {
  const { settings } = useStore();
  const [searchParams] = useSearchParams();
  const symbol = settings?.currency_symbol || '₹';

  const [orderNumber, setOrderNumber] = useState(searchParams.get('order') || '');
  const [lookupToken, setLookupToken] = useState(searchParams.get('token') || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [order, setOrder] = useState(null);
  const [searched, setSearched] = useState(false);

  const performLookup = async (num, tok) => {
    if (!num.trim() || !tok.trim()) return;
    setLoading(true);
    setError('');
    setSearched(true);
    try {
      const data = await fetchGuestOrderReceipt(num.trim(), tok.trim());
      setOrder(data);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to check order status.'));
      setOrder(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    document.title = `Track Order — ${settings?.store_name || 'Bite & Bliss'}`;
    const num = searchParams.get('order');
    const tok = searchParams.get('token');
    if (num && tok) {
      performLookup(num, tok);
    }
  }, [searchParams, settings?.store_name]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!orderNumber.trim() || !lookupToken.trim()) {
      setError('Enter both your Order Number and Tracking Token.');
      return;
    }
    performLookup(orderNumber, lookupToken);
  };

  const meta = order ? ORDER_STATUS_META[order.order_status] || { label: order.order_status, tone: 'neutral' } : null;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
      <div className="space-y-2">
        <p className="text-[11px] uppercase tracking-[0.2em] text-gold font-semibold">Order Lookup</p>
        <h1 className="font-serif text-4xl sm:text-5xl font-semibold text-ivory">Track Your Order</h1>
        <p className="text-sm text-cream">
          Enter your Bite &amp; Bliss order number and confirmation tracking token to view live progress.
        </p>
      </div>

      <Card>
        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <FormField label="Order Number" htmlFor="trk-num" required>
            <Input
              id="trk-num"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value.toUpperCase())}
              placeholder="BB-20261204-XXXXX"
            />
          </FormField>
          <FormField label="Tracking Token" htmlFor="trk-tok" required>
            <Input
              id="trk-tok"
              value={lookupToken}
              onChange={(e) => setLookupToken(e.target.value)}
              placeholder="Confirmation token"
            />
          </FormField>
          <Button type="submit" loading={loading}>
            <PackageSearch className="w-4 h-4" /> Track Order
          </Button>
        </form>
      </Card>

      <ErrorBanner message={error} />

      {searched && !loading && !order && !error && (
        <div className="rounded-xl bg-charcoal border border-gold-border p-8 text-center text-sm text-cream">
          No matching order was found for that order number and tracking token.
        </div>
      )}

      {order && (
        <Card
          title={`Order ${order.order_number}`}
          subtitle={`Placed ${formatDateTime(order.created_at)}`}
          action={<StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>}
        >
          <div className="space-y-4 text-sm">
            <div className="divide-y divide-gold-border/50">
              {(order.order_items || []).map((item) => (
                <div key={item.id} className="py-2.5 flex justify-between gap-3">
                  <span className="text-ivory">
                    {item.quantity} × {item.product_name_snapshot}
                  </span>
                  <span className="tabular-nums text-gold-light">{formatCurrency(item.line_total, symbol)}</span>
                </div>
              ))}
            </div>
            <div className="flex justify-between font-semibold text-gold-light pt-3 border-t border-gold-border">
              <span>Order Total</span>
              <span className="tabular-nums">{formatCurrency(order.total_amount, symbol)}</span>
            </div>
            {(order.shipment_reference || order.tracking_url) && (
              <div className="pt-3 border-t border-gold-border/50 space-y-1 text-xs">
                <p className="uppercase tracking-wider text-taupe">Dispatch Information</p>
                {order.shipment_reference && <p className="text-ivory">Shipment Ref: {order.shipment_reference}</p>}
                {order.tracking_url && (
                  <a href={order.tracking_url} target="_blank" rel="noreferrer" className="text-gold-light underline">
                    Track Shipment
                  </a>
                )}
              </div>
            )}
            {(order.order_status_history || []).length > 0 && (
              <div className="pt-3 border-t border-gold-border/50 space-y-2">
                <p className="text-xs uppercase tracking-wider text-taupe">Status History</p>
                {order.order_status_history.map((h) => (
                  <div key={h.id} className="flex justify-between text-xs text-cream">
                    <span>{ORDER_STATUS_META[h.to_status]?.label || h.to_status}</span>
                    <span className="text-taupe">{formatDateTime(h.created_at)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
