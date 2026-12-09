import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Circle, CreditCard, FileText, XCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../hooks/useConfirm';
import { cancelMyOrder, fetchMyOrderDetail } from '../../services/customerService';
import { openPrintableInvoiceWindow } from '../../services/invoiceService';
import {
  createRazorpayOrder,
  loadRazorpayCheckoutScript,
  reportRazorpayFailure,
  verifyRazorpayPayment,
} from '../../services/paymentService';
import { Button, Card, ConfirmDialog, EmptyState, ErrorBanner, LoadingState, StatusBadge } from '../../components/common/UI';
import { formatCurrency, formatDate, formatDateTime, getErrorMessage } from '../../utils/formatters';
import { ORDER_STATUS_META } from '../../utils/orderTransitions';

export function getTrackingSteps(fulfilmentType) {
  if (fulfilmentType === 'pickup') {
    return [
      { key: 'placed', label: 'Placed' },
      { key: 'confirmed', label: 'Confirmed' },
      { key: 'preparing', label: 'Preparing' },
      { key: 'ready_for_pickup', label: 'Ready for Pickup' },
      { key: 'completed', label: 'Completed' },
    ];
  }
  return [
    { key: 'placed', label: 'Placed' },
    { key: 'confirmed', label: 'Confirmed' },
    { key: 'preparing', label: 'Preparing' },
    { key: 'ready', label: 'Ready' },
    { key: 'out_for_delivery', label: 'Out for Delivery' },
    { key: 'completed', label: 'Completed' },
  ];
}

export function AccountOrderDetailPage() {
  const { id } = useParams();
  const { customerProfile, profile } = useAuth();
  const { settings } = useStore();
  const toast = useToast();
  const { dialog, confirm } = useConfirm();
  const symbol = settings?.currency_symbol || '₹';

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [retryingPayment, setRetryingPayment] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setOrder(
        await fetchMyOrderDetail(id, {
          customerId: customerProfile?.id || null,
          userEmail: profile?.email || null,
          userId: profile?.id || null,
        })
      );
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load order details.'));
    } finally {
      setLoading(false);
    }
  }, [id, customerProfile?.id, profile?.email, profile?.id]);

  useEffect(() => {
    document.title = `Order Details — ${settings?.store_name || 'Bite & Bliss'}`;
    load();
  }, [load, settings?.store_name]);

  const handleCancelOrder = async () => {
    const ok = await confirm({
      title: 'Cancel Order',
      message: `Are you sure you want to cancel order ${order.order_number}?`,
      confirmLabel: 'Yes, Cancel Order',
      danger: true,
    });
    if (!ok) return;
    setCancelling(true);
    try {
      await cancelMyOrder(order.id, 'Cancelled by customer from account');
      toast.success('Order cancelled successfully.');
      load();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Unable to cancel order.'));
    } finally {
      setCancelling(false);
    }
  };

  const handleRetryPayment = async () => {
    setRetryingPayment(true);
    try {
      const [rzpInit, RazorpayCtor] = await Promise.all([
        createRazorpayOrder({ existing_order_id: order.id }),
        loadRazorpayCheckoutScript(),
      ]);
      const rzp = new RazorpayCtor({
        key: rzpInit.key_id,
        amount: rzpInit.amount,
        currency: rzpInit.currency || 'INR',
        name: rzpInit.store_name || settings?.store_name || 'Bite & Bliss',
        description: `Order ${order.order_number}`,
        order_id: rzpInit.razorpay_order_id,
        prefill: rzpInit.prefill || {},
        theme: { color: '#C9A45C' },
        handler: async (response) => {
          try {
            const verified = await verifyRazorpayPayment({
              orderId: order.id,
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
            if (verified?.verified) {
              toast.success('Payment verified and order confirmed!');
            } else {
              toast.info(verified?.message || 'Payment verification pending.');
            }
            load();
          } catch (verErr) {
            toast.error(getErrorMessage(verErr, 'Payment verification failed.'));
          } finally {
            setRetryingPayment(false);
          }
        },
        modal: {
          ondismiss: async () => {
            await reportRazorpayFailure({
              orderId: order.id,
              razorpayOrderId: rzpInit.razorpay_order_id,
              reason: 'Customer closed retry payment modal',
            });
            setRetryingPayment(false);
          },
        },
      });
      rzp.open();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Unable to start payment retry.'));
      setRetryingPayment(false);
    }
  };

  const handleOpenInvoice = () => {
    const inv = Array.isArray(order?.invoices) ? order.invoices[0] : order?.invoices;
    if (!inv) return;
    try {
      openPrintableInvoiceWindow(inv, order);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  if (loading) return <LoadingState message="Loading order details..." />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;
  if (!order) {
    return (
      <EmptyState
        title="Order not found"
        description="This order could not be found in your account history."
        action={
          <Link to="/account/orders">
            <Button variant="secondary">Back to Order History</Button>
          </Link>
        }
      />
    );
  }

  const meta = ORDER_STATUS_META[order.order_status] || { label: order.order_status, tone: 'neutral' };
  const steps = getTrackingSteps(order.fulfilment_type);
  const activeStepIdx = steps.findIndex((s) => s.key === order.order_status);
  const isExceptionStatus = ['cancelled', 'delivery_failed', 'payment_failed', 'refund_pending', 'refunded'].includes(
    order.order_status
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/account/orders">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="w-4 h-4" /> Back to Orders
          </Button>
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-serif text-2xl sm:text-3xl text-gold-light">{order.order_number}</span>
          <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
          {(Array.isArray(order.invoices) ? order.invoices[0] : order.invoices) && (
            <Button variant="secondary" size="sm" onClick={handleOpenInvoice}>
              <FileText className="w-4 h-4" /> Print / PDF Invoice
            </Button>
          )}
          {order.payment_method === 'razorpay' &&
            ['pending', 'failed'].includes(order.payment_status) &&
            ['payment_pending', 'payment_failed'].includes(order.order_status) &&
            settings?.razorpay_enabled && (
              <Button size="sm" loading={retryingPayment} onClick={handleRetryPayment}>
                <CreditCard className="w-4 h-4" /> Complete Payment
              </Button>
            )}
          {order.order_status === 'placed' && (
            <Button variant="danger" size="sm" loading={cancelling} onClick={handleCancelOrder}>
              Cancel Order
            </Button>
          )}
        </div>
      </div>

      {/* Visual Status Stepper */}
      <Card title="Order Tracking">
        {isExceptionStatus ? (
          <div className="flex items-center gap-3 rounded-lg bg-danger/10 border border-danger/40 p-4 text-sm text-ivory">
            <XCircle className="w-5 h-5 text-danger shrink-0" />
            <div>
              <p className="font-semibold">{meta.label}</p>
              <p className="text-xs text-cream">Last updated {formatDateTime(order.updated_at)}</p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
            {steps.map((step, idx) => {
              const reached = activeStepIdx >= idx;
              return (
                <div
                  key={step.key}
                  className={`rounded-lg p-3 border text-center space-y-1.5 ${
                    reached ? 'bg-gold/10 border-gold/60 text-ivory' : 'bg-midnight border-gold-border/50 text-taupe'
                  }`}
                >
                  <div className="flex justify-center">
                    {reached ? <CheckCircle2 className="w-5 h-5 text-gold-light" /> : <Circle className="w-5 h-5 text-gold-border" />}
                  </div>
                  <p className="text-xs font-medium">{step.label}</p>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Items & Fulfilment */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card title="Items Ordered">
            <div className="divide-y divide-gold-border/50">
              {(order.order_items || []).map((item) => (
                <div key={item.id} className="py-3.5 flex items-start justify-between gap-4 text-sm">
                  <div>
                    <p className="font-medium text-ivory">
                      {item.quantity} × {item.product_name_snapshot}
                    </p>
                    {item.variant_snapshot?.variant_name && (
                      <p className="text-xs text-cream">Option: {item.variant_snapshot.variant_name}</p>
                    )}
                    {Array.isArray(item.customization_snapshot) && item.customization_snapshot.length > 0 && (
                      <p className="text-xs text-gold-light mt-0.5">
                        {item.customization_snapshot.map((c) => `${c.option_label || c.option_key}: ${c.value}`).join(' • ')}
                      </p>
                    )}
                    <p className="text-xs text-taupe tabular-nums mt-0.5">
                      Unit: {formatCurrency(item.unit_price, symbol)}
                    </p>
                  </div>
                  <span className="font-semibold text-gold-light tabular-nums shrink-0">
                    {formatCurrency(item.line_total, symbol)}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-4 pt-4 border-t border-gold-border/60 space-y-1.5 text-sm max-w-xs ml-auto">
              <div className="flex justify-between text-cream">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatCurrency(order.subtotal_amount, symbol)}</span>
              </div>
              {Number(order.discount_amount) > 0 && (
                <div className="flex justify-between text-success">
                  <span>Discount {order.coupon_code_snapshot ? `(${order.coupon_code_snapshot})` : ''}</span>
                  <span className="tabular-nums">-{formatCurrency(order.discount_amount, symbol)}</span>
                </div>
              )}
              <div className="flex justify-between text-cream">
                <span>Delivery</span>
                <span className="tabular-nums">{formatCurrency(order.delivery_charge, symbol)}</span>
              </div>
              {Number(order.tax_amount) > 0 && (
                <div className="flex justify-between text-cream">
                  <span>GST / Tax</span>
                  <span className="tabular-nums">{formatCurrency(order.tax_amount, symbol)}</span>
                </div>
              )}
              <div className="flex justify-between text-lg font-semibold text-gold-light pt-2 border-t border-gold-border">
                <span>Total</span>
                <span className="tabular-nums">{formatCurrency(order.total_amount, symbol)}</span>
              </div>
            </div>
          </Card>

          <Card title="Status Timeline Log">
            {(order.order_status_history || []).length === 0 ? (
              <p className="text-xs text-taupe">No status history entries yet.</p>
            ) : (
              <ul className="space-y-3 text-sm">
                {order.order_status_history.map((h) => (
                  <li key={h.id} className="flex items-start justify-between gap-3 border-b border-gold-border/40 pb-2.5">
                    <div>
                      <p className="text-ivory font-medium">
                        {ORDER_STATUS_META[h.to_status]?.label || h.to_status}
                      </p>
                      {h.note && <p className="text-xs text-cream mt-0.5">{h.note}</p>}
                    </div>
                    <span className="text-xs text-taupe whitespace-nowrap">{formatDateTime(h.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <Card title="Fulfilment & Payment">
          <div className="space-y-3 text-sm">
            <div>
              <p className="text-xs text-taupe">Fulfilment Type</p>
              <p className="text-ivory capitalize">{order.fulfilment_type}</p>
            </div>
            {order.scheduled_date && (
              <div>
                <p className="text-xs text-taupe">Scheduled Date &amp; Slot</p>
                <p className="text-ivory">
                  {formatDate(order.scheduled_date)} {order.delivery_slot?.slot_label ? `• ${order.delivery_slot.slot_label}` : ''}
                </p>
              </div>
            )}
            <div>
              <p className="text-xs text-taupe">Payment</p>
              <p className="text-ivory uppercase">
                {order.payment_method} ({String(order.payment_status).replace(/_/g, ' ')})
              </p>
            </div>
            {(order.shipment_reference || order.tracking_url) && (
              <div>
                <p className="text-xs text-taupe">Dispatch / Shipment Info</p>
                {order.shipment_reference && <p className="text-ivory">Ref: {order.shipment_reference}</p>}
                {order.tracking_url && (
                  <a href={order.tracking_url} target="_blank" rel="noreferrer" className="text-xs text-gold-light underline">
                    Open Tracking Link
                  </a>
                )}
              </div>
            )}
            {order.delivery_address_snapshot && (
              <div className="pt-3 border-t border-gold-border/50 text-xs text-cream space-y-0.5">
                <p className="text-taupe mb-1">Address / Pickup Snapshot:</p>
                {order.delivery_address_snapshot.pickup_address ? (
                  <p>{order.delivery_address_snapshot.pickup_address}</p>
                ) : (
                  <>
                    <p className="text-ivory font-medium">{order.delivery_address_snapshot.recipient_name}</p>
                    <p>{order.delivery_address_snapshot.address_line_1}</p>
                    {order.delivery_address_snapshot.address_line_2 && <p>{order.delivery_address_snapshot.address_line_2}</p>}
                    <p>
                      {order.delivery_address_snapshot.city}, {order.delivery_address_snapshot.state} —{' '}
                      {order.delivery_address_snapshot.postal_code}
                    </p>
                  </>
                )}
              </div>
            )}
          </div>
        </Card>
      </div>

      <ConfirmDialog dialog={dialog} />
    </div>
  );
}
