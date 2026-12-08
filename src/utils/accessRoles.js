export const ADMIN_ROLES = ['admin', 'manager'];

/** Built-in roles created for the staff portal and assigned from Admin → Staff & Roles. */
export const KNOWN_STAFF_ROLES = [
  'admin',
  'manager',
  'bakery_staff',
  'order_handler',
  'delivery_staff',
  'pastry_chef',
  'inventory_clerk',
  'dispatch_coordinator',
  'customer_support',
];

export function normalizeRoleCodes(value) {
  if (!Array.isArray(value)) return [];
  return value.map((role) => String(role || '').trim()).filter(Boolean);
}

/**
 * Staff are accounts given a staff role in Admin → Staff & Roles.
 * The customer role never counts, even when it is the only role on the account.
 */
export function resolveStaffRoles({ roles = [], staffRoles = null, permissions = [] } = {}) {
  const assigned = normalizeRoleCodes(roles).filter((role) => role !== 'customer');
  const explicit = Array.isArray(staffRoles)
    ? normalizeRoleCodes(staffRoles).filter((role) => role !== 'customer')
    : [];
  const known = assigned.filter((role) => KNOWN_STAFF_ROLES.includes(role));
  const permissionCodes = normalizeRoleCodes(permissions);
  const customWithPortal =
    permissionCodes.includes('staff_portal.access')
      ? assigned.filter((role) => !KNOWN_STAFF_ROLES.includes(role))
      : [];

  return Array.from(new Set([...explicit, ...known, ...customWithPortal]));
}

export function canAccessAdmin(roles) {
  return normalizeRoleCodes(roles).some((role) => ADMIN_ROLES.includes(role));
}

/** Where a successful sign-in on the shared login page should land. */
export function resolvePostLoginPath({
  fromPath = '',
  isActive = true,
  isAuthorizedAdmin = false,
  isAuthorizedStaff = false,
} = {}) {
  if (!isActive) return '/unauthorized';

  const path = String(fromPath || '');
  if (path.startsWith('/admin')) return isAuthorizedAdmin ? path : '/unauthorized';
  if (path.startsWith('/staff')) return isAuthorizedStaff ? path : '/unauthorized';

  if (path && path !== '/login' && path !== '/register') return path;
  if (isAuthorizedAdmin) return '/admin';
  if (isAuthorizedStaff) return '/staff/dashboard';
  return '/account';
}
