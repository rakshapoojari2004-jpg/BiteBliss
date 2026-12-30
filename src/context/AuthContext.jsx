import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../services/supabaseClient';
import { isMissingDatabaseObjectError } from '../utils/formatters';
import {
  ensureCustomerProfileRpc,
  fetchMyAccessProfile,
  fetchStaffRoleCodes,
  requestPasswordReset,
  signInWithEmail,
  signOutAdmin,
  signUpWithEmail,
  updateUserPassword,
} from '../services/authService';
import { canAccessAdmin, resolveStaffRoles } from '../utils/accessRoles';
import { upsertDemoCustomerFromOrder } from '../services/checkoutService';

const AuthContext = createContext(null);

const DEFAULT_ROLE_FALLBACK_PERMS = {
  bakery_staff: ['staff_portal.access', 'preparation.view', 'preparation.manage', 'tasks.view', 'notifications.view', 'staff_activity.view_own'],
  pastry_chef: ['staff_portal.access', 'preparation.view', 'preparation.manage', 'tasks.view', 'notifications.view', 'staff_activity.view_own'],
  order_handler: ['staff_portal.access', 'orders.view', 'orders.manage', 'deliveries.assign', 'customers.view', 'tasks.view', 'notifications.view', 'staff_activity.view_own'],
  delivery_staff: ['staff_portal.access', 'deliveries.view', 'deliveries.manage', 'tasks.view', 'notifications.view', 'staff_activity.view_own'],
  dispatch_coordinator: ['staff_portal.access', 'orders.view', 'deliveries.view', 'deliveries.assign', 'deliveries.manage', 'tasks.view', 'notifications.view', 'staff_activity.view_own'],
  inventory_clerk: ['staff_portal.access', 'inventory.view', 'inventory.adjust', 'tasks.view', 'notifications.view', 'staff_activity.view_own'],
  customer_support: ['staff_portal.access', 'orders.view', 'customers.view', 'tasks.view', 'notifications.view', 'staff_activity.view_own'],
};

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [accessProfile, setAccessProfile] = useState(null);
  const [customerProfile, setCustomerProfile] = useState(null);
  const [customerMigrationPending, setCustomerMigrationPending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  const loadAccessProfile = useCallback(async (currentSession) => {
    if (!currentSession) {
      setAccessProfile(null);
      setCustomerProfile(null);
      setCustomerMigrationPending(false);
      setAuthError(null);
      setLoading(false);
      return;
    }
    try {
      const data = await fetchMyAccessProfile();
      let staffRoleCodes = Array.isArray(data?.staff_roles) ? data.staff_roles : null;
      if (!Array.isArray(staffRoleCodes)) {
        try {
          staffRoleCodes = await fetchStaffRoleCodes(data?.roles || []);
        } catch {
          staffRoleCodes = null;
        }
      }
      setAccessProfile({ ...data, staff_roles: staffRoleCodes });
      setAuthError(null);

      // Ensure customer profile row exists for storefront shopping/account features
      try {
        const cust = await ensureCustomerProfileRpc();
        setCustomerProfile(cust);
        setCustomerMigrationPending(false);
      } catch (custErr) {
        const missing = isMissingDatabaseObjectError(custErr);
        setCustomerMigrationPending(missing);
        let fallbackCust = null;
        if (supabase && currentSession.user?.id) {
          const { data: existingCust } = await supabase
            .from('customers')
            .select('*')
            .eq('profile_id', currentSession.user.id)
            .maybeSingle();
          fallbackCust = existingCust || null;
        }
        setCustomerProfile(fallbackCust);
        if (!fallbackCust && currentSession.user?.id) {
          const detectedStaff = resolveStaffRoles({
            roles: data?.roles || [],
            staffRoles: staffRoleCodes,
            permissions: data?.permissions || [],
          });
          if (detectedStaff.length === 0 && !canAccessAdmin(data?.roles || [])) {
            const meta = currentSession.user.user_metadata || {};
            upsertDemoCustomerFromOrder({
              fullName:
                data?.profile?.full_name ||
                meta.full_name ||
                currentSession.user.email?.split('@')[0] ||
                'Customer',
              email: currentSession.user.email || data?.profile?.email || null,
              phone: data?.profile?.phone || meta.phone || null,
              userId: currentSession.user.id,
            });
          }
        }
      }
    } catch (err) {
      setAccessProfile(null);
      setCustomerProfile(null);
      setCustomerMigrationPending(false);
      setAuthError(err.message || 'Unable to verify session profile.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return undefined;
    }

    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      const currentSession = data?.session || null;
      setSession(currentSession);
      loadAccessProfile(currentSession);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      setLoading(true);
      loadAccessProfile(nextSession);
    });

    const syncSessionOnWake = async () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const { data } = await supabase.auth.getSession().catch(() => ({ data: null }));
      const active = data?.session || null;
      if (!active) return;
      const nowSec = Math.floor(Date.now() / 1000);
      if (active.expires_at && active.expires_at - nowSec < 180) {
        await supabase.auth.refreshSession().catch(() => {});
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('focus', syncSessionOnWake);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', syncSessionOnWake);
    }

    return () => {
      mounted = false;
      listener?.subscription?.unsubscribe();
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', syncSessionOnWake);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', syncSessionOnWake);
      }
    };
  }, [loadAccessProfile]);

  const profile = useMemo(() => {
    if (accessProfile?.profile) return accessProfile.profile;
    if (!session?.user) return null;
    const meta = session.user.user_metadata || {};
    return {
      id: session.user.id,
      email: session.user.email || '',
      full_name: meta.full_name || session.user.email?.split('@')[0] || 'Customer',
      phone: meta.phone || '',
      is_active: true,
    };
  }, [accessProfile, session]);

  const roles = useMemo(() => accessProfile?.roles || [], [accessProfile]);
  const rawPermissions = useMemo(() => accessProfile?.permissions || [], [accessProfile]);

  const isActive = Boolean(
    session && (accessProfile?.profile ? accessProfile.profile.is_active !== false : true)
  );

  const staffRoles = useMemo(
    () =>
      resolveStaffRoles({
        roles,
        staffRoles: accessProfile ? accessProfile.staff_roles : null,
        permissions: rawPermissions,
      }),
    [roles, accessProfile, rawPermissions]
  );

  const permissions = useMemo(() => {
    if (rawPermissions.length > 0 || staffRoles.length === 0) return rawPermissions;
    const derived = new Set(['staff_portal.access', 'notifications.view', 'staff_activity.view_own', 'tasks.view']);
    staffRoles.forEach((roleCode) => {
      (DEFAULT_ROLE_FALLBACK_PERMS[roleCode] || []).forEach((p) => derived.add(p));
    });
    return Array.from(derived);
  }, [rawPermissions, staffRoles]);

  const isAuthorizedAdmin = useMemo(
    () => Boolean(session && isActive && canAccessAdmin(roles)),
    [session, isActive, roles]
  );
  const isAuthorizedStaff = useMemo(
    () => Boolean(session && isActive && staffRoles.length > 0),
    [session, isActive, staffRoles]
  );
  const isCustomerOnly = Boolean(session && isActive && !isAuthorizedAdmin && !isAuthorizedStaff);

  const hasRole = useCallback((roleCode) => roles.includes(roleCode), [roles]);
  const hasPermission = useCallback(
    (permCode) => roles.includes('admin') || permissions.includes(permCode),
    [roles, permissions]
  );

  const value = useMemo(
    () => ({
      session,
      user: session?.user || null,
      profile,
      customerProfile,
      customerMigrationPending,
      roles,
      permissions,
      loading,
      authError,
      isConfigured: isSupabaseConfigured,
      isAuthenticated: Boolean(session),
      isActive,
      isAuthorizedAdmin,
      isAuthorizedStaff,
      staffRoles,
      isCustomer: isCustomerOnly,
      hasRole,
      hasPermission,
      signIn: signInWithEmail,
      signUp: signUpWithEmail,
      signOut: signOutAdmin,
      resetPassword: requestPasswordReset,
      updatePassword: updateUserPassword,
      refreshProfile: () => loadAccessProfile(session),
    }),
    [
      session,
      profile,
      customerProfile,
      customerMigrationPending,
      roles,
      permissions,
      loading,
      authError,
      isActive,
      isAuthorizedAdmin,
      isAuthorizedStaff,
      isCustomerOnly,
      staffRoles,
      hasRole,
      hasPermission,
      loadAccessProfile,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
