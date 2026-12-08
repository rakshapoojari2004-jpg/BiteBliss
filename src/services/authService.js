import { requireSupabase } from './supabaseClient';
import { buildAppUrl } from '../utils/appUrl';

export async function signInWithEmail({ email, password }) {
  const client = requireSupabase();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

export async function signUpWithEmail({ email, password, fullName, phone = '' }) {
  const client = requireSupabase();
  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: buildAppUrl('/login'),
      data: {
        full_name: fullName,
        phone: phone || null,
        signup_source: 'storefront',
      },
    },
  });
  if (error) throw error;
  return data;
}

export async function signOutAdmin() {
  const client = requireSupabase();
  const { error } = await client.auth.signOut();
  if (error) throw error;
}

export async function requestPasswordReset(email, redirectPath = '/login') {
  const client = requireSupabase();
  const redirectTo = buildAppUrl(redirectPath);
  const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo });
  if (error) throw error;
}

export async function resendSignupConfirmation(email) {
  const client = requireSupabase();
  const { error } = await client.auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo: buildAppUrl('/login') },
  });
  if (error) throw error;
}

export async function updateUserPassword(newPassword) {
  const client = requireSupabase();
  const { data, error } = await client.auth.updateUser({ password: newPassword });
  if (error) throw error;
  return data;
}

export async function fetchMyAccessProfile() {
  const client = requireSupabase();
  const { data, error } = await client.rpc('get_my_access_profile');
  if (error) throw error;
  return data;
}

/** Role codes marked as staff in Admin → Staff & Roles (is_staff_role). Customer is never included. */
export async function fetchStaffRoleCodes(roleCodes = []) {
  const codes = [...new Set(roleCodes.map((code) => String(code || '').trim()).filter((code) => code && code !== 'customer'))];
  if (codes.length === 0) return [];

  const client = requireSupabase();
  const { data, error } = await client.from('roles').select('code, is_staff_role').in('code', codes);
  if (error) throw error;
  return (data || []).filter((role) => role.is_staff_role && role.code && role.code !== 'customer').map((role) => role.code);
}

export async function ensureCustomerProfileRpc() {
  const client = requireSupabase();
  const { data, error } = await client.rpc('ensure_customer_profile');
  if (error) throw error;
  return data;
}

export async function logAdminAction({ action, entityType, entityId = null, before = null, after = null }) {
  const client = requireSupabase();
  const { error } = await client.rpc('log_admin_action', {
    p_action: action,
    p_entity_type: entityType,
    p_entity_id: entityId ? String(entityId) : null,
    p_before: before,
    p_after: after,
  });
  if (error) {
    console.warn('Audit log write failed:', error.message);
  }
}
