import { requireSupabase } from './supabaseClient';
import {
  findDemoOrderById,
  listAllDemoOrderRecords,
  updateDemoOrderRecord,
} from './checkoutService';

function isMissingPhase3Object(err) {
  const msg = String(err?.message || '');
  return (
    err?.code === '42P01' ||
    err?.code === '42883' ||
    err?.code === 'PGRST205' ||
    err?.code === 'PGRST202' ||
    msg.includes('Could not find the table') ||
    msg.includes('Could not find the function') ||
    msg.includes('does not exist')
  );
}

// ---- STAFF DIRECTORY FOR ASSIGNMENT ----
export async function fetchActiveStaffMembers() {
  const client = requireSupabase();
  const { data, error } = await client.rpc('get_active_staff_members');
  if (!error) return data || [];

  if (isMissingPhase3Object(error)) {
    const { data: profs, error: profErr } = await client
      .from('profiles')
      .select('id, full_name, email, is_active, user_roles!user_roles_user_id_fkey(roles(code, is_staff_role))')
      .eq('is_active', true);
    if (profErr) return [];
    return (profs || [])
      .map((p) => ({
        id: p.id,
        full_name: p.full_name,
        email: p.email,
        roles: (p.user_roles || []).map((ur) => ur.roles?.code).filter(Boolean),
        hasStaffRole: (p.user_roles || []).some((ur) => ur.roles?.is_staff_role),
      }))
      .filter((p) => p.hasStaffRole);
  }
  throw error;
}

const DEMO_TASKS_KEY = 'bb_demo_staff_tasks_v1';

function readDemoTasks() {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(DEMO_TASKS_KEY) : null;
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeDemoTasks(list) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(DEMO_TASKS_KEY, JSON.stringify(list));
    }
  } catch {
    // Ignore storage errors
  }
}

// ---- TASKS ----
export async function fetchStaffTasks({ status = '' } = {}) {
  const client = requireSupabase();
  let query = client
    .from('staff_tasks')
    .select(`
      *,
      assignee:profiles!staff_tasks_assigned_to_fkey(id, full_name, email),
      assigner:profiles!staff_tasks_assigned_by_fkey(id, full_name),
      order:orders(id, order_number, order_status, scheduled_date)
    `)
    .order('created_at', { ascending: false });

  if (status) query = query.eq('status', status);
  const { data, error } = await query;
  if (error) {
    if (isMissingPhase3Object(error)) {
      const localTasks = readDemoTasks();
      return status ? localTasks.filter((t) => t.status === status) : localTasks;
    }
    throw error;
  }
  return data || [];
}

export async function createStaffTask(payload) {
  const client = requireSupabase();
  const { data, error } = await client.from('staff_tasks').insert(payload).select().single();
  if (error) {
    if (isMissingPhase3Object(error)) {
      const members = await fetchActiveStaffMembers().catch(() => []);
      const assignee = members.find((m) => m.id === payload.assigned_to) || null;
      const nowIso = new Date().toISOString();
      const task = {
        ...payload,
        id: `demo-task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        status: 'pending',
        assignee: assignee ? { id: assignee.id, full_name: assignee.full_name, email: assignee.email } : null,
        created_at: nowIso,
        updated_at: nowIso,
        isDemoTask: true,
      };
      const existing = readDemoTasks();
      writeDemoTasks([task, ...existing].slice(0, 100));
      return task;
    }
    throw error;
  }
  return data;
}

export async function updateStaffTaskStatus({ taskId, status, note = '' }) {
  if (String(taskId || '').startsWith('demo-task-')) {
    const list = readDemoTasks();
    const idx = list.findIndex((t) => t.id === taskId);
    if (idx < 0) throw new Error('Task not found.');
    const nowIso = new Date().toISOString();
    list[idx] = {
      ...list[idx],
      status,
      completion_note: note || list[idx].completion_note || null,
      completed_at: status === 'completed' ? nowIso : list[idx].completed_at || null,
      updated_at: nowIso,
    };
    writeDemoTasks(list);
    return list[idx];
  }

  const client = requireSupabase();
  const { data, error } = await client.rpc('staff_update_task_status', {
    p_task_id: taskId,
    p_status: status,
    p_completion_note: note || null,
  });
  if (error) {
    if (isMissingPhase3Object(error)) {
      const err = new Error('Task status update is unavailable.');
      err.isMissingMigration = true;
      throw err;
    }
    throw error;
  }
  return data;
}

// ---- ORDERS, PREPARATION & DELIVERIES ----
export async function fetchStaffOrders({ status = '', search = '', fulfilment = '' } = {}) {
  const client = requireSupabase();
  let query = client
    .from('orders')
    .select(`
      *,
      delivery_zone:delivery_zones(zone_name, city),
      delivery_slot:delivery_slots(slot_label, start_time, end_time),
      order_items(id, product_name_snapshot, quantity, variant_snapshot, customization_snapshot)
    `)
    .order('scheduled_date', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: false });

  if (status) query = query.eq('order_status', status);
  if (fulfilment) query = query.eq('fulfilment_type', fulfilment);
  if (search) {
    const clean = search.trim();
    query = query.or(`order_number.ilike.%${clean}%,customer_name_snapshot.ilike.%${clean}%`);
  }

  const { data, error } = await query;
  if (error) throw error;

  const dbOrders = data || [];
  const demoOrders = listAllDemoOrderRecords().filter((o) => {
    if (status && o.order_status !== status) return false;
    if (fulfilment && o.fulfilment_type !== fulfilment) return false;
    if (search) {
      const clean = search.trim().toLowerCase();
      if (!`${o.order_number || ''} ${o.customer_name_snapshot || ''}`.toLowerCase().includes(clean)) {
        return false;
      }
    }
    return true;
  });

  const merged = [...dbOrders];
  for (const d of demoOrders) {
    if (!merged.some((o) => o.id === d.id || o.order_number === d.order_number)) {
      merged.push(d);
    }
  }
  return merged;
}

export async function fetchStaffOrderDetail(orderId) {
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
      delivery_slot:delivery_slots(slot_label, start_time, end_time),
      order_items(*),
      order_status_history(*, actor:profiles(full_name, email))
    `)
    .eq('id', orderId)
    .single();
  if (error) throw error;
  if (data?.order_status_history) {
    data.order_status_history.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }
  return data;
}

export async function staffUpdateOrderStatus({ orderId, newStatus, note = '' }) {
  if (String(orderId || '').startsWith('demo-')) {
    const updated = updateDemoOrderRecord(orderId, {
      order_status: newStatus,
      note: note || `Staff updated status to ${newStatus}`,
    });
    if (!updated) throw new Error('Order not found.');
    return updated;
  }

  const client = requireSupabase();
  const { data, error } = await client.rpc('staff_update_order_status', {
    p_order_id: orderId,
    p_new_status: newStatus,
    p_note: note || null,
  });
  if (error) {
    if (isMissingPhase3Object(error)) {
      const fallback = await client.rpc('admin_update_order_status', {
        p_order_id: orderId,
        p_new_status: newStatus,
        p_note: note || null,
      });
      if (fallback.error) throw fallback.error;
      return fallback.data;
    }
    throw error;
  }
  return data;
}

export async function staffAssignOrder({ orderId, deliveryStaffId = null, bakeryStaffId = null }) {
  if (String(orderId || '').startsWith('demo-')) {
    const updated = updateDemoOrderRecord(orderId, {
      assigned_staff_id: deliveryStaffId || null,
      bakery_staff_id: bakeryStaffId || null,
    });
    if (!updated) throw new Error('Order not found.');
    return updated;
  }

  const client = requireSupabase();
  const { data, error } = await client.rpc('staff_assign_order', {
    p_order_id: orderId,
    p_delivery_staff_id: deliveryStaffId || null,
    p_bakery_staff_id: bakeryStaffId || null,
  });
  if (error) {
    if (isMissingPhase3Object(error)) {
      const { data: updatedRow, error: updErr } = await client
        .from('orders')
        .update({ assigned_staff_id: deliveryStaffId || null })
        .eq('id', orderId)
        .select()
        .single();
      if (updErr) throw updErr;
      return updatedRow;
    }
    throw error;
  }
  return data;
}

export async function staffCollectCodPayment({ orderId, note = 'Cash collected on delivery' }) {
  if (String(orderId || '').startsWith('demo-')) {
    const updated = updateDemoOrderRecord(orderId, {
      payment_status: 'cod_collected',
      note,
    });
    if (!updated) throw new Error('Order not found.');
    return updated;
  }

  const client = requireSupabase();
  const { data, error } = await client.rpc('staff_collect_cod_payment', {
    p_order_id: orderId,
    p_note: note || null,
  });
  if (error) {
    if (isMissingPhase3Object(error)) {
      const { data: updatedRow, error: updErr } = await client
        .from('orders')
        .update({ payment_status: 'cod_collected' })
        .eq('id', orderId)
        .select()
        .single();
      if (updErr) throw updErr;
      await client
        .from('order_status_history')
        .insert({
          order_id: orderId,
          from_status: updatedRow.order_status,
          to_status: updatedRow.order_status,
          note: note || 'Cash on Delivery collected',
        })
        .then(() => {});
      return updatedRow;
    }
    throw error;
  }
  return data;
}

export async function getCustomCakeSignedUrl(storagePath) {
  if (!storagePath) return '';
  const client = requireSupabase();
  const { data, error } = await client.storage.from('custom-cake-uploads').createSignedUrl(storagePath, 3600);
  if (error) return '';
  return data?.signedUrl || '';
}

// ---- NOTIFICATIONS & ACTIVITY ----
export async function fetchStaffNotifications() {
  const client = requireSupabase();
  const { data, error } = await client
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return data || [];
}

export async function markStaffNotificationRead(id) {
  const client = requireSupabase();
  const { error } = await client
    .from('notifications')
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw error;
}

export async function fetchMyStaffActivity(userId) {
  const client = requireSupabase();
  const [logsRes, movRes] = await Promise.all([
    client
      .from('audit_logs')
      .select('*')
      .eq('actor_user_id', userId)
      .order('created_at', { ascending: false })
      .limit(100),
    client
      .from('inventory_movements')
      .select('*, product:products(name, sku)')
      .eq('performed_by', userId)
      .order('created_at', { ascending: false })
      .limit(50),
  ]);
  return {
    auditLogs: logsRes.error ? [] : logsRes.data || [],
    inventoryMovements: movRes.error ? [] : movRes.data || [],
  };
}

// ---- OPERATIONAL REPORTS ----
export async function fetchStaffOperationalReport({ fromDate, toDate }) {
  const client = requireSupabase();
  const { data, error } = await client.rpc('get_staff_operational_report', {
    p_from_date: fromDate,
    p_to_date: toDate,
  });
  if (!error) return data;

  if (isMissingPhase3Object(error)) {
    const { data: orders, error: ordErr } = await client
      .from('orders')
      .select('order_status, fulfilment_type, payment_status, created_at')
      .gte('created_at', `${fromDate}T00:00:00Z`)
      .lte('created_at', `${toDate}T23:59:59Z`);
    if (ordErr) throw ordErr;
    const dbOrders = orders || [];
    const demoOrders = listAllDemoOrderRecords().filter((o) => {
      if (fromDate && o.created_at && o.created_at < `${fromDate}T00:00:00`) return false;
      if (toDate && o.created_at && o.created_at > `${toDate}T23:59:59Z`) return false;
      return true;
    });
    const list = [...dbOrders];
    for (const d of demoOrders) {
      if (!list.some((o) => o.id === d.id || o.order_number === d.order_number)) {
        list.push(d);
      }
    }
    const status_counts = {};
    const fulfilment_counts = {};
    let cod_collected_count = 0;
    for (const o of list) {
      status_counts[o.order_status] = (status_counts[o.order_status] || 0) + 1;
      fulfilment_counts[o.fulfilment_type] = (fulfilment_counts[o.fulfilment_type] || 0) + 1;
      if (o.payment_status === 'cod_collected') cod_collected_count += 1;
    }
    const task_counts = {};
    readDemoTasks().forEach((t) => {
      task_counts[t.status] = (task_counts[t.status] || 0) + 1;
    });
    return {
      from_date: fromDate,
      to_date: toDate,
      total_orders: list.length,
      status_counts,
      fulfilment_counts,
      cod_collected_count,
      task_counts,
    };
  }
  throw error;
}

// ---- SELF PROFILE ----
export async function updateStaffOwnProfile({ userId, fullName, phone }) {
  const client = requireSupabase();
  const { data, error } = await client
    .from('profiles')
    .update({ full_name: fullName, phone: phone || null })
    .eq('id', userId)
    .select()
    .single();
  if (error) throw error;
  return data;
}
