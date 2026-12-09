import { requireSupabase } from './supabaseClient';
import { logAdminAction } from './authService';
import { fetchOrderPayments } from './paymentService';
import {
  findDemoCustomerById,
  findDemoOrderById,
  listAllDemoOrderRecords,
  listDemoCustomerRecords,
  updateDemoCustomerRecord,
  updateDemoOrderRecord,
} from './checkoutService';

function matchesOrderFilters(o, { status = '', search = '', fromDate = '', toDate = '' } = {}) {
  if (status && o.order_status !== status) return false;
  if (fromDate && o.created_at && o.created_at < `${fromDate}T00:00:00`) return false;
  if (toDate && o.created_at && o.created_at > `${toDate}T23:59:59Z`) return false;
  if (search) {
    const clean = search.trim().toLowerCase();
    const hay = `${o.order_number || ''} ${o.customer_name_snapshot || ''} ${o.customer_phone_snapshot || ''} ${o.customer_email_snapshot || ''}`.toLowerCase();
    if (!hay.includes(clean)) return false;
  }
  return true;
}

// ---- ORDERS ----
export async function fetchOrders({ status = '', search = '', fromDate = '', toDate = '' } = {}) {
  const client = requireSupabase();
  let query = client
    .from('orders')
    .select('*, delivery_zone:delivery_zones(zone_name), delivery_slot:delivery_slots(slot_label)')
    .order('created_at', { ascending: false });

  if (status) query = query.eq('order_status', status);
  if (fromDate) query = query.gte('created_at', `${fromDate}T00:00:00Z`);
  if (toDate) query = query.lte('created_at', `${toDate}T23:59:59Z`);
  if (search) {
    const clean = search.trim();
    query = query.or(
      `order_number.ilike.%${clean}%,customer_name_snapshot.ilike.%${clean}%,customer_phone_snapshot.ilike.%${clean}%,customer_email_snapshot.ilike.%${clean}%`
    );
  }

  const { data, error } = await query;
  if (error) throw error;

  const dbOrders = data || [];
  const demoOrders = listAllDemoOrderRecords().filter((o) =>
    matchesOrderFilters(o, { status, search, fromDate, toDate })
  );
  const merged = [...dbOrders];
  for (const d of demoOrders) {
    if (!merged.some((o) => o.id === d.id || o.order_number === d.order_number)) {
      merged.push(d);
    }
  }
  merged.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  return merged;
}

export async function fetchOrderDetail(orderId) {
  if (String(orderId || '').startsWith('demo-')) {
    const demo = findDemoOrderById(orderId);
    if (!demo) throw new Error('Order not found.');
    return demo;
  }

  const client = requireSupabase();
  const { data, error } = await client
    .from('orders')
    .select(`
      *,
      delivery_zone:delivery_zones(zone_name, city),
      delivery_slot:delivery_slots(slot_label),
      order_items(*),
      order_status_history(*, actor:profiles(full_name, email)),
      invoices(*, invoice_items(*))
    `)
    .eq('id', orderId)
    .single();
  if (error) throw error;
  if (data?.order_status_history) {
    data.order_status_history.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }
  const payments = await fetchOrderPayments(orderId).catch(() => []);
  return { ...data, payments };
}

export async function updateOrderStatus({ orderId, newStatus, note = '' }) {
  if (String(orderId || '').startsWith('demo-')) {
    const updated = updateDemoOrderRecord(orderId, {
      order_status: newStatus,
      note: note || `Status updated to ${newStatus}`,
    });
    if (!updated) throw new Error('Order not found.');
    return updated;
  }

  const client = requireSupabase();
  const { data, error } = await client.rpc('admin_update_order_status', {
    p_order_id: orderId,
    p_new_status: newStatus,
    p_note: note || null,
  });
  if (error) throw error;
  return data;
}

export async function updateOrderAdminNotes(orderId, adminNotes) {
  if (String(orderId || '').startsWith('demo-')) {
    const updated = updateDemoOrderRecord(orderId, { admin_notes: adminNotes });
    if (!updated) throw new Error('Order not found.');
    return updated;
  }

  const client = requireSupabase();
  const { data, error } = await client
    .from('orders')
    .update({ admin_notes: adminNotes })
    .eq('id', orderId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function updateOrderTracking(orderId, { shipmentReference = '', trackingUrl = '' }) {
  const payload = {
    shipment_reference: shipmentReference.trim() || null,
    tracking_url: trackingUrl.trim() || null,
  };
  if (String(orderId || '').startsWith('demo-')) {
    const updated = updateDemoOrderRecord(orderId, payload);
    if (!updated) throw new Error('Order not found.');
    return updated;
  }

  const client = requireSupabase();
  const { data, error } = await client
    .from('orders')
    .update(payload)
    .eq('id', orderId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

// ---- CUSTOMERS ----
export async function fetchCustomers(search = '') {
  const client = requireSupabase();
  let query = client
    .from('customers')
    .select('*, customer_addresses(id, city, postal_code, is_default), orders(id, total_amount, created_at)')
    .order('created_at', { ascending: false });

  if (search) {
    const clean = search.trim();
    query = query.or(`full_name.ilike.%${clean}%,email.ilike.%${clean}%,phone.ilike.%${clean}%`);
  }

  const { data, error } = await query;
  if (error) throw error;

  const dbCustomers = data || [];
  const demoCustomers = listDemoCustomerRecords(search);
  const demoOrders = listAllDemoOrderRecords();

  const enrichedDb = dbCustomers.map((c) => {
    const cEmail = c.email ? String(c.email).trim().toLowerCase() : null;
    const cPhone = c.phone ? String(c.phone).trim() : null;
    const matchingDemo = demoOrders.filter(
      (o) =>
        (cEmail && o.customer_email_snapshot && String(o.customer_email_snapshot).trim().toLowerCase() === cEmail) ||
        (cPhone && o.customer_phone_snapshot && String(o.customer_phone_snapshot).trim() === cPhone)
    );
    const mergedOrders = [...(c.orders || [])];
    for (const d of matchingDemo) {
      if (!mergedOrders.some((o) => o.id === d.id)) {
        mergedOrders.push({ id: d.id, total_amount: d.total_amount, created_at: d.created_at });
      }
    }
    return { ...c, orders: mergedOrders };
  });

  const merged = [...enrichedDb];
  for (const dc of demoCustomers) {
    const dcEmail = dc.email ? String(dc.email).trim().toLowerCase() : null;
    const existsInDb = merged.some(
      (c) =>
        c.id === dc.id ||
        (dcEmail && c.email && String(c.email).trim().toLowerCase() === dcEmail)
    );
    if (!existsInDb) {
      merged.push(dc);
    }
  }
  merged.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  return merged;
}

export async function fetchCustomerDetail(customerId) {
  if (String(customerId || '').startsWith('demo-cust-')) {
    const demo = findDemoCustomerById(customerId);
    if (!demo) throw new Error('Customer record not found.');
    return demo;
  }

  const client = requireSupabase();
  const { data, error } = await client
    .from('customers')
    .select('*, customer_addresses(*), orders(id, order_number, order_status, payment_status, total_amount, created_at)')
    .eq('id', customerId)
    .single();
  if (error) throw error;

  const cEmail = data.email ? String(data.email).trim().toLowerCase() : null;
  const cPhone = data.phone ? String(data.phone).trim() : null;
  const demoOrders = listAllDemoOrderRecords().filter(
    (o) =>
      (cEmail && o.customer_email_snapshot && String(o.customer_email_snapshot).trim().toLowerCase() === cEmail) ||
      (cPhone && o.customer_phone_snapshot && String(o.customer_phone_snapshot).trim() === cPhone)
  );
  const mergedOrders = [...(data.orders || [])];
  for (const d of demoOrders) {
    if (!mergedOrders.some((o) => o.id === d.id || o.order_number === d.order_number)) {
      mergedOrders.push({
        id: d.id,
        order_number: d.order_number,
        order_status: d.order_status,
        payment_status: d.payment_status,
        total_amount: d.total_amount,
        created_at: d.created_at,
      });
    }
  }
  return { ...data, orders: mergedOrders };
}

export async function updateCustomerRecord(customerId, payload) {
  if (String(customerId || '').startsWith('demo-cust-')) {
    const updated = updateDemoCustomerRecord(customerId, payload);
    if (!updated) throw new Error('Customer record not found.');
    return updated;
  }

  const client = requireSupabase();
  const { data, error } = await client
    .from('customers')
    .update(payload)
    .eq('id', customerId)
    .select()
    .single();
  if (error) throw error;
  await logAdminAction({ action: 'customer.updated', entityType: 'customers', entityId: customerId, after: payload });
  return data;
}

// ---- COUPONS ----
export async function fetchCoupons() {
  const client = requireSupabase();
  const { data, error } = await client.from('coupons').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function saveCoupon(payload, existingId = null) {
  const client = requireSupabase();
  const normalized = { ...payload, code: payload.code.trim().toUpperCase() };
  if (existingId) {
    const { data, error } = await client.from('coupons').update(normalized).eq('id', existingId).select().single();
    if (error) throw error;
    await logAdminAction({ action: 'coupon.updated', entityType: 'coupons', entityId: data.id, after: { code: data.code, is_active: data.is_active } });
    return data;
  }
  const { data, error } = await client.from('coupons').insert(normalized).select().single();
  if (error) throw error;
  await logAdminAction({ action: 'coupon.created', entityType: 'coupons', entityId: data.id, after: { code: data.code } });
  return data;
}
