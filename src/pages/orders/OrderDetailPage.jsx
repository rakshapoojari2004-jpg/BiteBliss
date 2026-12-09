import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CreditCard, FileText } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { fetchOrderDetail, updateOrderAdminNotes, updateOrderStatus, updateOrderTracking } from '../../services/commerceService';
import { issueOrderInvoice, openPrintableInvoiceWindow } from '../../services/invoiceService';
import { Button, Card, EmptyState, ErrorBanner, LoadingState, StatusBadge } from '../../components/common/UI';
import { FormField, Input, Select, Textarea } from '../../components/forms/FormControls';
import { formatCurrency, formatDate, formatDateTime, getErrorMessage } from '../../utils/formatters';
import { getAllowedNextStatuses, ORDER_STATUS_META, PAYMENT_STATUS_META } from '../../utils/orderTransitions';

export function OrderDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canManage = hasPermission('orders.manage');

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [nextStatus, setNextStatus] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [adminNotes, setAdminNotes] = useState('');
  const [shipmentRef, setShipmentRef] = useState('');
  const [trackingUrl, setTrackingUrl] = useState('');
  const [updating, setUpdating] = useState(false);
  const [issuingInvoice, setIssuingInvoice] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchOrderDetail(id);
      setOrder(data);
      setAdminNotes(data.admin_notes || '');
      setShipmentRef(data.shipment_reference || '');
      setTrackingUrl(data.tracking_url || '');
      const allowed = getAllowedNextStatuses(data.order_status, data.fulfilment_type);
      setNextStatus(allowed[0] || '');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load order details.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleStatusUpdate = async (e) => {
    e.preventDefault();
    if (!nextStatus) return;
    setUpdating(true);
    try {
      await updateOrderStatus({ orderId: id, newStatus: nextStatus, note: statusNote.trim() });
      toast.success('Order status updated.');
      setStatusNote('');
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setUpdating(false);
    }
  };

  const handleSaveNotes = async () => {
    try {
      await updateOrderAdminNotes(id, adminNotes);
      toast.success('Admin notes saved.');
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleSaveTracking = async () => {
    try {
      await updateOrderTracking(id, { shipmentReference: shipmentRef, trackingUrl });
      toast.success('Shipment tracking updated.');
      load();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Run database_phase4_migration.sql before saving shipment tracking fields.'));
    }
  };

  const orderInvoice = Array.isArray(order?.invoices) ? order.invoices[0] : order?.invoices;

  const handleIssueInvoice = async () => {
    setIssuingInvoice(true);
    try {
      await issueOrderInvoice({ orderId: id });
      toast.success('Immutable invoice snapshot generated.');
      load();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Unable to issue invoice.'));
    } finally {
      setIssuingInvoice(false);
    }
  };

  const handlePrintInvoice = () => {
    if (!orderInvoice) return;
    try {
      openPrintableInvoiceWindow(orderInvoice, order);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  if (loading) return <LoadingState />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;
  if (!order) {
    return (
      <EmptyState
        title="Order not found"
        description="This order could not be loaded."
        action={
          <Button variant="secondary" onClick={() => navigate('/admin/orders')}>
            Back to Orders
          </Button>
        }
      />
    );
  }

  const meta = ORDER_STATUS_META[order.order_status] || { label: order.order_status, tone: 'neutral' };
  const allowedNext = getAllowedNextStatuses(order.order_status, order.fulfilment_type);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" onClick={() => navigate('/admin/orders')}>
          <ArrowLeft className="w-4 h-4" /> Back to Orders
        </Button>
        <div className="flex items-center gap-3">
          <span className="font-serif text-2xl text-gold-light">{order.order_number}</span>
          <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card title="Order Line Items (Historical Snapshots)">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-gold-border text-xs uppercase text-gold-light">
                    <th className="py-2 pr-3">Item</th>
                    <th className="py-2 pr-3">Qty</th>
                    <th className="py-2 pr-3">Unit Price</th>
                    <th className="py-2 pr-3">Tax</th>
                    <th className="py-2 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gold-border/40">
                  {(order.order_items || []).map((item) => (
                    <tr key={item.id}>
                      <td className="py-3 pr-3">
                        <p className="font-medium text-ivory">{item.product_name_snapshot}</p>
                        {item.sku_snapshot && <p className="text-xs text-taupe">SKU: {item.sku_snapshot}</p>}
                        {item.variant_snapshot && Object.keys(item.variant_snapshot).length > 0 && (
                          <p className="text-xs text-cream">Variant: {JSON.stringify(item.variant_snapshot)}</p>
                        )}
                        {Array.isArray(item.customization_snapshot) && item.customization_snapshot.length > 0 && (
                          <p className="text-xs text-gold-light">
                            Customizations: {JSON.stringify(item.customization_snapshot)}
                          </p>
                        )}
                      </td>
                      <td className="py-3 pr-3 tabular-nums">{item.quantity}</td>
                      <td className="py-3 pr-3 tabular-nums">{formatCurrency(item.unit_price)}</td>
                      <td className="py-3 pr-3 tabular-nums">{formatCurrency(item.tax_amount)}</td>
                      <td className="py-3 text-right tabular-nums font-medium">{formatCurrency(item.line_total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 pt-4 border-t border-gold-border/60 space-y-1.5 text-sm max-w-xs ml-auto">
              <div className="flex justify-between text-cream">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatCurrency(order.subtotal_amount)}</span>
              </div>
              <div className="flex justify-between text-cream">
                <span>Discount {order.coupon_code_snapshot ? `(${order.coupon_code_snapshot})` : ''}</span>
                <span className="tabular-nums">-{formatCurrency(order.discount_amount)}</span>
              </div>
              <div className="flex justify-between text-cream">
                <span>Delivery</span>
                <span className="tabular-nums">{formatCurrency(order.delivery_charge)}</span>
              </div>
              <div className="flex justify-between text-cream">
                <span>Tax</span>
                <span className="tabular-nums">{formatCurrency(order.tax_amount)}</span>
              </div>
              <div className="flex justify-between text-base font-semibold text-gold-light pt-2 border-t border-gold-border/50">
                <span>Total</span>
                <span className="tabular-nums">{formatCurrency(order.total_amount)}</span>
              </div>
            </div>
          </Card>

          <Card title="Order Status History">
            {(order.order_status_history || []).length === 0 ? (
              <p className="text-sm text-taupe">No status transitions recorded yet.</p>
            ) : (
              <ul className="space-y-3">
                {order.order_status_history.map((h) => (
                  <li key={h.id} className="flex items-start justify-between gap-3 text-sm border-b border-gold-border/40 pb-2.5">
                    <div>
                      <p className="text-ivory">
                        {h.from_status ? `${h.from_status} → ` : ''}
                        <strong className="text-gold-light">{h.to_status}</strong>
                      </p>
                      {h.note && <p className="text-xs text-cream mt-0.5">{h.note}</p>}
                      <p className="text-xs text-taupe">By: {h.actor?.full_name || h.actor?.email || 'System'}</p>
                    </div>
                    <span className="text-xs text-taupe whitespace-nowrap">{formatDateTime(h.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Customer & Fulfilment">
            <div className="space-y-2 text-sm">
              <p className="font-medium text-ivory">{order.customer_name_snapshot}</p>
              <p className="text-cream">{order.customer_email_snapshot || 'No email'}</p>
              <p className="text-cream">{order.customer_phone_snapshot || 'No phone'}</p>
              <div className="pt-3 border-t border-gold-border/50 space-y-1 text-xs">
                <p>
                  <span className="text-taupe">Fulfilment:</span>{' '}
                  <span className="capitalize text-ivory">{order.fulfilment_type}</span>
                </p>
                <p>
                  <span className="text-taupe">Scheduled Date:</span> {formatDate(order.scheduled_date)}
                </p>
                <p>
                  <span className="text-taupe">Delivery Slot:</span> {order.delivery_slot?.slot_label || '—'}
                </p>
                <p>
                  <span className="text-taupe">Payment:</span> {String(order.payment_method || 'cod').toUpperCase()} (
                  {String(order.payment_status || 'pending').replace(/_/g, ' ')})
                </p>
                {Number(order.shipping_tax_amount || 0) > 0 && (
                  <p>
                    <span className="text-taupe">Shipping Tax:</span> {formatCurrency(order.shipping_tax_amount)}
                  </p>
                )}
              </div>
              {order.delivery_address_snapshot && (
                <div className="pt-3 border-t border-gold-border/50 text-xs text-cream">
                  <p className="text-taupe mb-1">Delivery Address Snapshot:</p>
                  <pre className="whitespace-pre-wrap font-sans">{JSON.stringify(order.delivery_address_snapshot, null, 2)}</pre>
                </div>
              )}
              {order.customer_notes && (
                <div className="pt-3 border-t border-gold-border/50 text-xs">
                  <p className="text-taupe">Customer Notes:</p>
                  <p className="text-ivory mt-0.5">{order.customer_notes}</p>
                </div>
              )}
            </div>
          </Card>

          <Card
            title="Invoice & Receipt"
            action={
              orderInvoice ? (
                <Button size="sm" onClick={handlePrintInvoice}>
                  <FileText className="w-4 h-4" /> Print / PDF
                </Button>
              ) : (
                canManage &&
                !String(id).startsWith('demo-') && (
                  <Button size="sm" variant="secondary" loading={issuingInvoice} onClick={handleIssueInvoice}>
                    <FileText className="w-4 h-4" /> Generate Invoice
                  </Button>
                )
              )
            }
          >
            {orderInvoice ? (
              <div className="space-y-1.5 text-xs">
                <p className="text-ivory font-semibold text-sm">{orderInvoice.invoice_number}</p>
                <p className="text-cream">
                  Type: <span className="uppercase text-gold-light">{String(orderInvoice.invoice_type).replace(/_/g, ' ')}</span>
                </p>
                <p className="text-taupe">Issued: {formatDateTime(orderInvoice.issued_at)}</p>
                {orderInvoice.seller_gstin_snapshot && (
                  <p className="text-cream">Seller GSTIN: {orderInvoice.seller_gstin_snapshot}</p>
                )}
              </div>
            ) : (
              <p className="text-xs text-taupe">
                No invoice issued yet. Historical snapshots are preserved immutably once generated.
              </p>
            )}
          </Card>

          <Card
            title="Payment Transactions"
            action={
              <Link to="/admin/payments" className="text-xs text-gold-light hover:underline inline-flex items-center gap-1">
                <CreditCard className="w-3.5 h-3.5" /> All Payments
              </Link>
            }
          >
            {(order.payments || []).length === 0 ? (
              <p className="text-xs text-taupe">
                No gateway payment records logged for this order ({String(order.payment_method || 'cod').toUpperCase()} —{' '}
                {String(order.payment_status || 'pending').replace(/_/g, ' ')}).
              </p>
            ) : (
              <ul className="space-y-2.5 text-xs">
                {order.payments.map((p) => {
                  const pMeta = PAYMENT_STATUS_META[p.status] || { label: p.status, tone: 'neutral' };
                  return (
                    <li key={p.id} className="rounded-lg bg-midnight border border-gold-border/60 p-3 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-ivory uppercase">{p.method || p.provider}</span>
                        <StatusBadge tone={pMeta.tone}>{pMeta.label}</StatusBadge>
                      </div>
                      <p className="text-gold-light font-semibold tabular-nums">{formatCurrency(p.amount)}</p>
                      {p.razorpay_order_id && <p className="text-taupe font-mono">Rzp Ord: {p.razorpay_order_id}</p>}
                      {p.razorpay_payment_id && <p className="text-cream font-mono">Rzp Pay: {p.razorpay_payment_id}</p>}
                      {p.failure_reason && <p className="text-danger">{p.failure_reason}</p>}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {canManage && (
            <Card title="Update Order Status">
              {allowedNext.length === 0 ? (
                <p className="text-xs text-taupe">No further transitions configured from "{meta.label}".</p>
              ) : (
                <form onSubmit={handleStatusUpdate} className="space-y-3">
                  <FormField label="Next Status" htmlFor="ord-next">
                    <Select id="ord-next" value={nextStatus} onChange={(e) => setNextStatus(e.target.value)}>
                      {allowedNext.map((s) => (
                        <option key={s} value={s}>
                          {ORDER_STATUS_META[s]?.label || s}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                  <FormField label="Transition Note" htmlFor="ord-note">
                    <Textarea id="ord-note" rows={2} value={statusNote} onChange={(e) => setStatusNote(e.target.value)} />
                  </FormField>
                  <Button type="submit" className="w-full" loading={updating}>
                    Apply Status Update
                  </Button>
                </form>
              )}

              <div className="mt-5 pt-4 border-t border-gold-border/50 space-y-2">
                <FormField label="Internal Admin Notes" htmlFor="ord-admin-notes">
                  <Textarea
                    id="ord-admin-notes"
                    rows={2}
                    value={adminNotes}
                    onChange={(e) => setAdminNotes(e.target.value)}
                  />
                </FormField>
                <Button variant="secondary" size="sm" onClick={handleSaveNotes}>
                  Save Internal Notes
                </Button>
              </div>

              <div className="mt-5 pt-4 border-t border-gold-border/50 space-y-2.5">
                <FormField label="Shipment Reference (Optional)" htmlFor="ord-ship-ref">
                  <Input
                    id="ord-ship-ref"
                    value={shipmentRef}
                    onChange={(e) => setShipmentRef(e.target.value)}
                    placeholder="Optional dispatch / rider reference"
                  />
                </FormField>
                <FormField label="Tracking URL (Optional)" htmlFor="ord-track-url">
                  <Input
                    id="ord-track-url"
                    type="url"
                    value={trackingUrl}
                    onChange={(e) => setTrackingUrl(e.target.value)}
                    placeholder="https://..."
                  />
                </FormField>
                <Button variant="secondary" size="sm" onClick={handleSaveTracking}>
                  Save Tracking Info
                </Button>
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
