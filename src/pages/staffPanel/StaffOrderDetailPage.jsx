import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  fetchActiveStaffMembers,
  fetchStaffOrderDetail,
  getCustomCakeSignedUrl,
  staffAssignOrder,
  staffCollectCodPayment,
  staffUpdateOrderStatus,
} from '../../services/staffService';
import { Button, Card, EmptyState, ErrorBanner, LoadingState, StatusBadge } from '../../components/common/UI';
import { FormField, Select, Textarea } from '../../components/forms/FormControls';
import { formatCurrency, formatDate, formatDateTime, getErrorMessage } from '../../utils/formatters';
import { getStaffRoleAllowedNextStatuses, ORDER_STATUS_META } from '../../utils/orderTransitions';

export function StaffOrderDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { profile, hasPermission } = useAuth();
  const toast = useToast();

  const canManageOrders = hasPermission('orders.manage');
  const canAssign = hasPermission('deliveries.assign') || canManageOrders;
  const canPrep = hasPermission('preparation.manage');
  const canDeliveries = hasPermission('deliveries.manage');

  const [order, setOrder] = useState(null);
  const [staffList, setStaffList] = useState([]);
  const [photoUrls, setPhotoUrls] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [nextStatus, setNextStatus] = useState('');
  const [note, setNote] = useState('');
  const [deliveryStaffId, setDeliveryStaffId] = useState('');
  const [bakeryStaffId, setBakeryStaffId] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [data, members] = await Promise.all([
        fetchStaffOrderDetail(id),
        canAssign ? fetchActiveStaffMembers().catch(() => []) : Promise.resolve([]),
      ]);
      setOrder(data);
      setStaffList(members);
      setDeliveryStaffId(data.assigned_staff_id || '');
      setBakeryStaffId(data.bakery_staff_id || '');

      const allowed = getStaffRoleAllowedNextStatuses({
        currentStatus: data.order_status,
        fulfilmentType: data.fulfilment_type,
        canManageOrders,
        canManagePreparation: canPrep,
        canManageDeliveries: canDeliveries,
        isAssignedDeliveryStaff: data.assigned_staff_id === profile?.id,
      });
      setNextStatus(allowed[0] || '');

      // Resolve any custom cake upload signed URLs
      const paths = [];
      (data.order_items || []).forEach((item) => {
        (item.customization_snapshot || []).forEach((c) => {
          if (c.storage_path) paths.push(c.storage_path);
        });
      });
      if (paths.length > 0) {
        const entries = await Promise.all(paths.map(async (p) => [p, await getCustomCakeSignedUrl(p)]));
        setPhotoUrls(Object.fromEntries(entries));
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load order details.'));
    } finally {
      setLoading(false);
    }
  }, [id, canAssign, canManageOrders, canPrep, canDeliveries, profile?.id]);

  useEffect(() => {
    document.title = 'Staff Order Details — Bite & Bliss';
    load();
  }, [load]);

  const handleStatusSubmit = async (e) => {
    e.preventDefault();
    if (!nextStatus) return;
    setSaving(true);
    try {
      await staffUpdateOrderStatus({ orderId: id, newStatus: nextStatus, note: note.trim() });
      toast.success('Order status updated.');
      setNote('');
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleAssign = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await staffAssignOrder({
        orderId: id,
        deliveryStaffId: deliveryStaffId || null,
        bakeryStaffId: bakeryStaffId || null,
      });
      toast.success('Staff assignment updated.');
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleCollectCod = async () => {
    setSaving(true);
    try {
      await staffCollectCodPayment({ orderId: id });
      toast.success('Cash on Delivery recorded as collected.');
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;
  if (!order) {
    return (
      <EmptyState
        title="Order not found"
        description="This order could not be loaded or is not assigned to your workspace."
        action={
          <Button variant="secondary" onClick={() => navigate('/staff/orders')}>
            Back to Orders
          </Button>
        }
      />
    );
  }

  const meta = ORDER_STATUS_META[order.order_status] || { label: order.order_status, tone: 'neutral' };
  const allowedNext = getStaffRoleAllowedNextStatuses({
    currentStatus: order.order_status,
    fulfilmentType: order.fulfilment_type,
    canManageOrders,
    canManagePreparation: canPrep,
    canManageDeliveries: canDeliveries,
    isAssignedDeliveryStaff: order.assigned_staff_id === profile?.id,
  });

  const deliveryStaffOptions = staffList.filter((s) =>
    (s.roles || []).some((r) => ['delivery_staff', 'dispatch_coordinator', 'manager', 'admin'].includes(r))
  );
  const bakeryStaffOptions = staffList.filter((s) =>
    (s.roles || []).some((r) => ['bakery_staff', 'pastry_chef', 'manager', 'admin'].includes(r))
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" onClick={() => navigate('/staff/orders')}>
          <ArrowLeft className="w-4 h-4" /> Back to Orders
        </Button>
        <div className="flex items-center gap-3">
          <span className="font-serif text-2xl text-gold-light">{order.order_number}</span>
          <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card title="Line Items & Customizations">
            <div className="divide-y divide-gold-border/40 text-sm">
              {(order.order_items || []).map((item) => (
                <div key={item.id} className="py-3.5 flex justify-between gap-4">
                  <div className="space-y-1">
                    <p className="font-medium text-ivory">
                      {item.quantity} × {item.product_name_snapshot}
                    </p>
                    {item.variant_snapshot?.variant_name && (
                      <p className="text-xs text-cream">Variant: {item.variant_snapshot.variant_name}</p>
                    )}
                    {Array.isArray(item.customization_snapshot) &&
                      item.customization_snapshot.map((c, idx) => (
                        <div key={idx} className="text-xs text-gold-light">
                          <span>
                            {c.option_label || c.option_key}: {c.value}
                          </span>
                          {c.storage_path && photoUrls[c.storage_path] && (
                            <div className="mt-1">
                              <img
                                src={photoUrls[c.storage_path]}
                                alt="Custom cake upload"
                                className="w-24 h-24 rounded object-cover border border-gold-border"
                              />
                            </div>
                          )}
                        </div>
                      ))}
                  </div>
                  <span className="tabular-nums text-gold-light font-medium">{formatCurrency(item.line_total)}</span>
                </div>
              ))}
            </div>
            <div className="pt-3 border-t border-gold-border flex justify-between font-semibold text-gold-light">
              <span>Order Total</span>
              <span className="tabular-nums">{formatCurrency(order.total_amount)}</span>
            </div>
          </Card>

          <Card title="Status History">
            {(order.order_status_history || []).length === 0 ? (
              <p className="text-xs text-taupe">No status changes recorded yet.</p>
            ) : (
              <ul className="space-y-2.5 text-sm">
                {order.order_status_history.map((h) => (
                  <li key={h.id} className="flex justify-between gap-3 border-b border-gold-border/40 pb-2">
                    <div>
                      <p className="text-ivory">
                        {h.from_status ? `${h.from_status} → ` : ''}
                        <strong className="text-gold-light">{h.to_status}</strong>
                      </p>
                      {h.note && <p className="text-xs text-cream">{h.note}</p>}
                    </div>
                    <span className="text-xs text-taupe">{formatDateTime(h.created_at)}</span>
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
              <p className="text-cream">{order.customer_phone_snapshot || 'No phone'}</p>
              <p className="text-xs text-taupe">
                Fulfilment: <span className="capitalize text-ivory">{order.fulfilment_type}</span> •{' '}
                {order.scheduled_date ? formatDate(order.scheduled_date) : 'Unscheduled'}
              </p>
              {order.delivery_slot?.slot_label && (
                <p className="text-xs text-cream">Slot: {order.delivery_slot.slot_label}</p>
              )}
              {order.delivery_address_snapshot && (
                <div className="pt-2 border-t border-gold-border/50 text-xs text-cream">
                  {order.delivery_address_snapshot.pickup_address ? (
                    <p>Pickup: {order.delivery_address_snapshot.pickup_address}</p>
                  ) : (
                    <>
                      <p>{order.delivery_address_snapshot.address_line_1}</p>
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

          {canAssign && (
            <Card title="Assign Staff">
              <form onSubmit={handleAssign} className="space-y-3">
                <FormField label="Bakery Staff" htmlFor="stf-bakery">
                  <Select id="stf-bakery" value={bakeryStaffId} onChange={(e) => setBakeryStaffId(e.target.value)}>
                    <option value="">Unassigned</option>
                    {bakeryStaffOptions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.full_name || s.email}
                      </option>
                    ))}
                  </Select>
                </FormField>
                {order.fulfilment_type === 'delivery' && (
                  <FormField label="Delivery Staff" htmlFor="stf-delivery">
                    <Select id="stf-delivery" value={deliveryStaffId} onChange={(e) => setDeliveryStaffId(e.target.value)}>
                      <option value="">Unassigned</option>
                      {deliveryStaffOptions.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.full_name || s.email}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                )}
                <Button type="submit" variant="secondary" className="w-full" loading={saving}>
                  Save Assignment
                </Button>
              </form>
            </Card>
          )}

          {allowedNext.length > 0 && (
            <Card title="Update Status">
              <form onSubmit={handleStatusSubmit} className="space-y-3">
                <FormField label="Next Status" htmlFor="stf-next">
                  <Select id="stf-next" value={nextStatus} onChange={(e) => setNextStatus(e.target.value)}>
                    {allowedNext.map((s) => (
                      <option key={s} value={s}>
                        {ORDER_STATUS_META[s]?.label || s}
                      </option>
                    ))}
                  </Select>
                </FormField>
                <FormField label="Operational Note" htmlFor="stf-note">
                  <Textarea id="stf-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
                </FormField>
                <Button type="submit" className="w-full" loading={saving}>
                  Update Status
                </Button>
              </form>
            </Card>
          )}

          {order.payment_method === 'cod' && order.payment_status === 'cod_pending' && (canDeliveries || canManageOrders) && (
            <Card title="COD Collection">
              <Button variant="secondary" className="w-full" loading={saving} onClick={handleCollectCod}>
                <CheckCircle2 className="w-4 h-4 text-success" /> Confirm Cash Collected
              </Button>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
