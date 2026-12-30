import { createEphemeralSupabaseClient, requireSupabase } from './supabaseClient';
import { logAdminAction } from './authService';
import { updatePublicStorefrontCache } from './storefrontService';
import { extractEdgeFunctionError } from '../utils/formatters';

// ---- TAX CONFIGURATIONS ----
export async function fetchTaxConfigurations() {
  const client = requireSupabase();
  const { data, error } = await client
    .from('tax_configurations')
    .select('*, tax_components(*)')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

const PHASE4_TAX_CONFIG_KEYS = ['pricing_mode', 'rate_percent'];

export async function saveTaxConfiguration(payload, components = [], existingId = null) {
  const client = requireSupabase();
  let config;
  const performWrite = async (dataPayload) =>
    existingId
      ? client.from('tax_configurations').update(dataPayload).eq('id', existingId).select().single()
      : client.from('tax_configurations').insert(dataPayload).select().single();

  let { data, error } = await performWrite(payload);
  if (error && (String(error.code || '') === 'PGRST204' || String(error.code || '') === '42703')) {
    const trimmed = { ...payload };
    PHASE4_TAX_CONFIG_KEYS.forEach((k) => delete trimmed[k]);
    const retry = await performWrite(trimmed);
    data = retry.data;
    error = retry.error;
  }
  if (error) throw error;
  config = data;

  if (existingId) {
    const { error: delErr } = await client.from('tax_components').delete().eq('tax_configuration_id', config.id);
    if (delErr) throw delErr;
  }
  if (components.length > 0) {
    const rows = components.map((c) => ({
      tax_configuration_id: config.id,
      component_type: c.component_type,
      rate_percent: Number(c.rate_percent || 0),
      is_active: c.is_active ?? true,
    }));
    const { error: compErr } = await client.from('tax_components').insert(rows);
    if (compErr) throw compErr;
  }

  await logAdminAction({
    action: existingId ? 'tax_config.updated' : 'tax_config.created',
    entityType: 'tax_configurations',
    entityId: config.id,
    after: { name: config.name, tax_type: config.tax_type, is_active: config.is_active },
  });
  return config;
}

// ---- BANNERS ----
export async function fetchBanners() {
  const client = requireSupabase();
  const { data, error } = await client
    .from('banners')
    .select('*')
    .order('display_order', { ascending: true })
    .order('created_at', { ascending: false });
  if (error) throw error;
  const rows = data || [];
  updatePublicStorefrontCache({ banners: rows.filter((b) => b.is_active !== false) });
  return rows;
}

export async function saveBanner(payload, existingId = null) {
  const client = requireSupabase();
  if (existingId) {
    const { data, error } = await client.from('banners').update(payload).eq('id', existingId).select().single();
    if (error) throw error;
    await logAdminAction({ action: 'banner.updated', entityType: 'banners', entityId: data.id, after: { title: data.title } });
    return data;
  }
  const { data, error } = await client.from('banners').insert(payload).select().single();
  if (error) throw error;
  await logAdminAction({ action: 'banner.created', entityType: 'banners', entityId: data.id, after: { title: data.title } });
  return data;
}

export async function deleteBanner(id) {
  const client = requireSupabase();
  const { error } = await client.from('banners').delete().eq('id', id);
  if (error) throw error;
  await logAdminAction({ action: 'banner.deleted', entityType: 'banners', entityId: id });
}

// ---- DELIVERY ZONES & SLOTS ----
export async function fetchDeliveryZones() {
  const client = requireSupabase();
  const { data, error } = await client.from('delivery_zones').select('*').order('zone_name');
  if (error) throw error;
  return data || [];
}

export async function saveDeliveryZone(payload, existingId = null) {
  const client = requireSupabase();
  if (existingId) {
    const { data, error } = await client.from('delivery_zones').update(payload).eq('id', existingId).select().single();
    if (error) throw error;
    await logAdminAction({ action: 'delivery_zone.updated', entityType: 'delivery_zones', entityId: data.id });
    return data;
  }
  const { data, error } = await client.from('delivery_zones').insert(payload).select().single();
  if (error) throw error;
  await logAdminAction({ action: 'delivery_zone.created', entityType: 'delivery_zones', entityId: data.id });
  return data;
}

export async function fetchDeliverySlots() {
  const client = requireSupabase();
  const { data, error } = await client.from('delivery_slots').select('*').order('display_order').order('start_time');
  if (error) throw error;
  return data || [];
}

export async function saveDeliverySlot(payload, existingId = null) {
  const client = requireSupabase();
  if (existingId) {
    const { data, error } = await client.from('delivery_slots').update(payload).eq('id', existingId).select().single();
    if (error) throw error;
    await logAdminAction({ action: 'delivery_slot.updated', entityType: 'delivery_slots', entityId: data.id });
    return data;
  }
  const { data, error } = await client.from('delivery_slots').insert(payload).select().single();
  if (error) throw error;
  await logAdminAction({ action: 'delivery_slot.created', entityType: 'delivery_slots', entityId: data.id });
  return data;
}

// ---- BUSINESS SETTINGS ----
export async function fetchBusinessSettings() {
  const client = requireSupabase();
  const { data, error } = await client.from('business_settings').select('*').eq('singleton_key', 'default').single();
  if (error) throw error;
  if (data) updatePublicStorefrontCache({ settings: data });
  return data;
}

const PHASE4_SETTINGS_KEYS = [
  'registered_state',
  'delivery_enabled',
  'default_delivery_charge',
  'free_delivery_threshold',
  'shipping_taxable',
  'shipping_tax_configuration_id',
  'cod_enabled',
  'razorpay_enabled',
  'razorpay_mode',
  'razorpay_key_id',
  'razorpay_methods_json',
  'invoice_enabled',
  'invoice_prefix',
  'invoice_auto_generate_on_paid',
  'invoice_terms',
  'email_notifications_enabled',
  'email_sender_name',
  'email_sender_address',
];

export async function updateBusinessSettings(id, payload) {
  const client = requireSupabase();
  let phase4Pending = false;
  let { data, error } = await client
    .from('business_settings')
    .update(payload)
    .eq('id', id)
    .select()
    .single();

  if (error && (String(error.code || '') === 'PGRST204' || String(error.code || '') === '42703')) {
    const basePayload = { ...payload };
    PHASE4_SETTINGS_KEYS.forEach((k) => delete basePayload[k]);
    const retry = await client
      .from('business_settings')
      .update(basePayload)
      .eq('id', id)
      .select()
      .single();
    data = retry.data;
    error = retry.error;
    phase4Pending = true;
  }

  if (error) throw error;
  if (data) updatePublicStorefrontCache({ settings: data });
  await logAdminAction({
    action: 'business_settings.updated',
    entityType: 'business_settings',
    entityId: id,
    after: { store_name: data.store_name, store_status: data.store_status, is_gst_registered: data.is_gst_registered },
  });
  return { ...data, phase4Pending };
}

// ---- STAFF, ROLES & PERMISSIONS ----
export async function fetchStaffDirectory() {
  const client = requireSupabase();
  const [profilesRes, rolesRes, permsRes] = await Promise.all([
    client
      .from('profiles')
      .select('*, user_roles!user_roles_user_id_fkey(role_id, roles(id, code, name, is_staff_role))')
      .order('created_at', { ascending: false }),
    client.from('roles').select('*, role_permissions(permission_id, permissions(code, module, description))').order('id'),
    client.from('permissions').select('*').order('module').order('code'),
  ]);
  if (profilesRes.error) throw profilesRes.error;
  if (rolesRes.error) throw rolesRes.error;
  if (permsRes.error) throw permsRes.error;
  return {
    profiles: profilesRes.data || [],
    roles: rolesRes.data || [],
    permissions: permsRes.data || [],
  };
}

export async function manageStaffRole({ targetUserId, roleCode, assign, isActive = null }) {
  const client = requireSupabase();
  const { data, error } = await client.rpc('admin_manage_staff_role', {
    p_target_user_id: targetUserId,
    p_role_code: roleCode,
    p_assign: assign,
    p_is_active: isActive,
  });
  if (error) throw error;
  return data;
}

export async function saveRoleWithPermissions({ code, name, description = '', isStaffRole = true, permissionCodes = [] }) {
  const client = requireSupabase();
  const cleanCode = String(code || '').trim().toLowerCase();
  const { data, error } = await client.rpc('admin_save_role_and_permissions', {
    p_code: cleanCode,
    p_name: name,
    p_description: description || null,
    p_is_staff_role: Boolean(isStaffRole),
    p_permission_codes: permissionCodes,
  });
  if (!error) return data;

  const isMissingRpc =
    error.code === '42883' ||
    error.code === 'PGRST202' ||
    error.message?.includes('Could not find the function');
  if (!isMissingRpc) throw error;

  // Phase 1 fallback: update permissions directly for existing roles via role_permissions_admin_manage RLS
  const { data: existingRole, error: roleLookupErr } = await client
    .from('roles')
    .select('id, code, name, is_staff_role')
    .eq('code', cleanCode)
    .maybeSingle();

  if (roleLookupErr) throw roleLookupErr;
  if (!existingRole) {
    throw new Error(
      'Adding brand-new custom role codes requires running database_phase3_migration.sql in Supabase SQL Editor. You can edit permissions for existing roles right away.'
    );
  }

  const { data: permRows, error: permErr } = await client
    .from('permissions')
    .select('id, code')
    .in('code', permissionCodes.length > 0 ? permissionCodes : ['__none__']);
  if (permErr) throw permErr;

  const { error: delErr } = await client
    .from('role_permissions')
    .delete()
    .eq('role_id', existingRole.id);
  if (delErr) throw delErr;

  if ((permRows || []).length > 0) {
    const { error: insErr } = await client.from('role_permissions').insert(
      permRows.map((p) => ({
        role_id: existingRole.id,
        permission_id: p.id,
      }))
    );
    if (insErr) throw insErr;
  }

  return existingRole;
}

export async function provisionStaffAccount({ email, fullName, phone = '', roleCode, mode = 'create', password = '' }) {
  const client = requireSupabase();
  const cleanEmail = email.trim().toLowerCase();
  const cleanName = fullName.trim();

  // 1. Prefer server-side Edge Function when deployed
  try {
    const { data, error } = await client.functions.invoke('admin-provision-staff', {
      body: {
        email: cleanEmail,
        full_name: cleanName,
        phone: phone || null,
        role_code: roleCode,
        mode,
        password: mode === 'create' ? password : '',
      },
    });
    if (!error && !data?.error) {
      return data;
    }
    if (data?.error) {
      throw new Error(data.error);
    }
    const msg = await extractEdgeFunctionError(error, 'Failed to provision staff account.');
    const rawMsg = String(error?.message || '');
    const isEdgeUnavailable =
      rawMsg.includes('Failed to send') ||
      rawMsg.includes('404') ||
      rawMsg.includes('not found') ||
      rawMsg.includes('Relay') ||
      rawMsg.includes('FunctionsFetchError');
    if (!isEdgeUnavailable) {
      throw new Error(msg);
    }
  } catch (edgeErr) {
    const msg = String(edgeErr?.message || '');
    const isEdgeUnavailable =
      msg.includes('Failed to send') ||
      msg.includes('404') ||
      msg.includes('not found') ||
      msg.includes('Failed to fetch');
    if (!isEdgeUnavailable) {
      throw edgeErr;
    }
  }

  // 2. Fallback when Edge Function is not deployed: create via ephemeral client without altering Admin session
  if (mode === 'invite') {
    throw new Error(
      'Email invitations require deploying the "admin-provision-staff" Edge Function. Switch Provisioning Mode to "Create Account Immediately" to create a staff account directly.'
    );
  }

  const tempClient = createEphemeralSupabaseClient();
  const { data: signUpData, error: signUpErr } = await tempClient.auth.signUp({
    email: cleanEmail,
    password,
    options: {
      emailRedirectTo: `${window.location.origin}/staff/login`,
      data: {
        full_name: cleanName,
        phone: phone || null,
        signup_source: 'admin_staff_create',
      },
    },
  });

  if (signUpErr) throw signUpErr;
  const newUser = signUpData?.user;
  if (!newUser?.id) {
    throw new Error('Staff account creation did not return a user ID.');
  }
  if (Array.isArray(newUser.identities) && newUser.identities.length === 0) {
    throw new Error('An account with this email already exists.');
  }

  // Assign requested staff role & ensure active status via Admin RPC
  await manageStaffRole({
    targetUserId: newUser.id,
    roleCode,
    assign: true,
    isActive: true,
  });

  // Remove default customer role if auto-assigned by Phase 2 signup trigger
  if (roleCode !== 'customer') {
    await manageStaffRole({
      targetUserId: newUser.id,
      roleCode: 'customer',
      assign: false,
    }).catch(() => {});
  }

  await logAdminAction({
    action: 'staff.created',
    entityType: 'profiles',
    entityId: newUser.id,
    after: { email: cleanEmail, full_name: cleanName, role_code: roleCode, mode: 'create' },
  });

  return {
    ok: true,
    user_id: newUser.id,
    email: cleanEmail,
    role_code: roleCode,
    needs_email_confirmation: !signUpData?.session,
  };
}

// ---- NOTIFICATIONS & AUDIT LOGS ----
export async function fetchNotifications() {
  const client = requireSupabase();
  const { data, error } = await client
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return data || [];
}

export async function markNotificationRead(id) {
  const client = requireSupabase();
  const { error } = await client
    .from('notifications')
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw error;
}

export async function fetchAuditLogs({ entityType = '', action = '' } = {}) {
  const client = requireSupabase();
  let query = client
    .from('audit_logs')
    .select('*, actor:profiles(full_name, email)')
    .order('created_at', { ascending: false })
    .limit(150);
  if (entityType) query = query.eq('entity_type', entityType);
  if (action) query = query.ilike('action', `%${action.trim()}%`);
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}
