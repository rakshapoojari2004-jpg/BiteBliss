export const PAYMENT_STATUS_META = {
  pending: { label: 'Pending', tone: 'warning' },
  authorized: { label: 'Authorized', tone: 'gold' },
  paid: { label: 'Paid', tone: 'success' },
  failed: { label: 'Failed', tone: 'danger' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
  refund_pending: { label: 'Refund Pending', tone: 'warning' },
  partially_refunded: { label: 'Partially Refunded', tone: 'warning' },
  refunded: { label: 'Refunded', tone: 'neutral' },
  cod_pending: { label: 'COD Pending', tone: 'warning' },
  cod_collected: { label: 'COD Collected', tone: 'success' },
};

export const ORDER_STATUS_META = {
  payment_pending: { label: 'Payment Pending', tone: 'warning' },
  payment_failed: { label: 'Payment Failed', tone: 'danger' },
  placed: { label: 'Placed', tone: 'neutral' },
  confirmed: { label: 'Confirmed', tone: 'gold' },
  preparing: { label: 'Preparing', tone: 'gold' },
  ready: { label: 'Ready', tone: 'gold' },
  out_for_delivery: { label: 'Out for Delivery', tone: 'gold' },
  ready_for_pickup: { label: 'Ready for Pickup', tone: 'gold' },
  completed: { label: 'Completed', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'danger' },
  delivery_failed: { label: 'Delivery Failed', tone: 'danger' },
  refund_pending: { label: 'Refund Pending', tone: 'warning' },
  refunded: { label: 'Refunded', tone: 'neutral' },
};

export const ORDER_TRANSITIONS = {
  payment_pending: ['placed', 'confirmed', 'payment_failed', 'cancelled'],
  payment_failed: ['payment_pending', 'cancelled'],
  placed: ['confirmed', 'preparing', 'cancelled'],
  confirmed: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['out_for_delivery', 'ready_for_pickup', 'completed', 'cancelled'],
  out_for_delivery: ['completed', 'delivery_failed'],
  ready_for_pickup: ['completed', 'cancelled'],
  delivery_failed: ['out_for_delivery', 'cancelled', 'refund_pending'],
  cancelled: ['refund_pending'],
  refund_pending: ['refunded'],
  completed: ['refund_pending'],
  refunded: [],
};

export function getAllowedNextStatuses(currentStatus, fulfilmentType = 'delivery') {
  const candidates = ORDER_TRANSITIONS[currentStatus] || [];
  if (currentStatus === 'ready') {
    return candidates.filter((s) =>
      fulfilmentType === 'pickup' ? s !== 'out_for_delivery' : s !== 'ready_for_pickup'
    );
  }
  return candidates;
}

export function getStaffRoleAllowedNextStatuses({
  currentStatus,
  fulfilmentType = 'delivery',
  canManageOrders = false,
  canManagePreparation = false,
  canManageDeliveries = false,
  isAssignedDeliveryStaff = false,
}) {
  if (canManageOrders) {
    return getAllowedNextStatuses(currentStatus, fulfilmentType);
  }
  const allowed = [];
  if (canManagePreparation) {
    if (currentStatus === 'confirmed') allowed.push('preparing');
    if (currentStatus === 'preparing') allowed.push('ready');
  }
  if (canManageDeliveries && isAssignedDeliveryStaff) {
    if (currentStatus === 'ready' && fulfilmentType === 'delivery') allowed.push('out_for_delivery');
    if (currentStatus === 'out_for_delivery') allowed.push('completed', 'delivery_failed');
  }
  return Array.from(new Set(allowed));
}
