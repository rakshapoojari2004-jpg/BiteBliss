import { describe, expect, it } from 'vitest';
import { canAccessAdmin, resolvePostLoginPath, resolveStaffRoles } from '../utils/accessRoles';

describe('resolveStaffRoles', () => {
  it('treats a customer-only account as not staff', () => {
    expect(resolveStaffRoles({ roles: ['customer'], permissions: ['staff_portal.access'] })).toEqual([]);
    expect(resolveStaffRoles({ roles: [], permissions: ['staff_portal.access'] })).toEqual([]);
  });

  it('recognizes staff roles assigned from Admin Staff & Roles', () => {
    expect(resolveStaffRoles({ roles: ['customer', 'bakery_staff'] })).toEqual(['bakery_staff']);
    expect(resolveStaffRoles({ roles: ['delivery_staff'] })).toEqual(['delivery_staff']);
  });

  it('lets admin and manager open the staff site', () => {
    expect(resolveStaffRoles({ roles: ['admin'] })).toEqual(['admin']);
    expect(resolveStaffRoles({ roles: ['manager'] })).toEqual(['manager']);
    expect(canAccessAdmin(['admin'])).toBe(true);
    expect(canAccessAdmin(['manager'])).toBe(true);
    expect(canAccessAdmin(['bakery_staff'])).toBe(false);
    expect(canAccessAdmin(['customer'])).toBe(false);
  });

  it('includes custom staff roles flagged in the database or granted staff portal access', () => {
    expect(
      resolveStaffRoles({
        roles: ['customer', 'cake_decorator'],
        staffRoles: ['cake_decorator'],
      })
    ).toEqual(['cake_decorator']);

    expect(
      resolveStaffRoles({
        roles: ['cake_decorator'],
        permissions: ['staff_portal.access'],
      })
    ).toEqual(['cake_decorator']);

    expect(resolveStaffRoles({ roles: ['cake_decorator'], permissions: [] })).toEqual([]);
  });
});

describe('resolvePostLoginPath', () => {
  it('sends each account to the sites that role can open', () => {
    expect(resolvePostLoginPath({ isAuthorizedAdmin: true, isAuthorizedStaff: true })).toBe('/admin');
    expect(resolvePostLoginPath({ isAuthorizedStaff: true })).toBe('/staff/dashboard');
    expect(resolvePostLoginPath({})).toBe('/account');
  });

  it('keeps customers on the customer site and blocks other portals', () => {
    expect(resolvePostLoginPath({ fromPath: '/checkout' })).toBe('/checkout');
    expect(resolvePostLoginPath({ fromPath: '/staff/dashboard' })).toBe('/unauthorized');
    expect(resolvePostLoginPath({ fromPath: '/admin' })).toBe('/unauthorized');
  });

  it('lets staff open the customer site and blocks the admin site', () => {
    expect(resolvePostLoginPath({ fromPath: '/account/orders', isAuthorizedStaff: true })).toBe('/account/orders');
    expect(resolvePostLoginPath({ fromPath: '/admin/products', isAuthorizedStaff: true })).toBe('/unauthorized');
    expect(resolvePostLoginPath({ fromPath: '/staff/orders', isAuthorizedStaff: true })).toBe('/staff/orders');
  });

  it('lets admin open admin, staff, and customer pages', () => {
    const flags = { isAuthorizedAdmin: true, isAuthorizedStaff: true };
    expect(resolvePostLoginPath({ ...flags, fromPath: '/admin/staff' })).toBe('/admin/staff');
    expect(resolvePostLoginPath({ ...flags, fromPath: '/staff/dashboard' })).toBe('/staff/dashboard');
    expect(resolvePostLoginPath({ ...flags, fromPath: '/' })).toBe('/');
  });
});
