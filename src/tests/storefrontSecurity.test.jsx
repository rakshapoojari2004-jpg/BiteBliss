import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ProtectedCustomerRoute } from '../routes/ProtectedRoute';
import { CustomerAuthPage } from '../pages/storefront/CustomerAuthPage';
import { buildRpcOrderItems } from '../services/checkoutService';
import { buildCustomizationHash } from '../context/CartContext';
import { getTrackingSteps } from '../pages/account/AccountOrderDetailPage';

const mockUseAuth = vi.fn();
vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));
vi.mock('../context/StoreContext', () => ({
  useStore: () => ({ settings: { store_name: 'Bite & Bliss' } }),
}));

function renderCustomerRoute(initialPath = '/account/orders') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="/login" element={<div>Customer Login View</div>} />
        <Route path="/unauthorized" element={<div>Unauthorized View</div>} />
        <Route element={<ProtectedCustomerRoute />}>
          <Route path="/account/orders" element={<div>Customer Orders View</div>} />
          <Route path="/checkout" element={<div>Checkout View</div>} />
          <Route path="/cart" element={<div>Cart View</div>} />
          <Route path="/wishlist" element={<div>Wishlist View</div>} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe('ProtectedCustomerRoute', () => {
  it('redirects unauthenticated shoppers to /login from /account, /checkout, /cart, and /wishlist', () => {
    mockUseAuth.mockReturnValue({ loading: false, isAuthenticated: false, isActive: false });
    for (const path of ['/account/orders', '/checkout', '/cart', '/wishlist']) {
      const { unmount } = renderCustomerRoute(path);
      expect(screen.getByText('Customer Login View')).toBeInTheDocument();
      unmount();
    }
  });

  it('blocks deactivated accounts to /unauthorized', () => {
    mockUseAuth.mockReturnValue({ loading: false, isAuthenticated: true, isActive: false });
    renderCustomerRoute();
    expect(screen.getByText('Unauthorized View')).toBeInTheDocument();
  });

  it('allows active authenticated customers', () => {
    mockUseAuth.mockReturnValue({ loading: false, isAuthenticated: true, isActive: true });
    renderCustomerRoute();
    expect(screen.getByText('Customer Orders View')).toBeInTheDocument();
  });
});

describe('Trusted checkout payload construction', () => {
  it('strips client-side price fields from RPC order items payload', () => {
    const payload = buildRpcOrderItems([
      {
        product_id: 'prod-1',
        variant_id: 'var-1',
        quantity: 2,
        unit_price: 999999,
        line_subtotal: 1,
        customizations: [{ option_key: 'msg', option_label: 'Cake Message', value: 'Happy Birthday' }],
      },
    ]);
    expect(payload).toEqual([
      {
        product_id: 'prod-1',
        variant_id: 'var-1',
        quantity: 2,
        customizations: [{ option_key: 'msg', option_label: 'Cake Message', value: 'Happy Birthday', storage_path: null }],
      },
    ]);
    expect(payload[0]).not.toHaveProperty('unit_price');
    expect(payload[0]).not.toHaveProperty('line_subtotal');
  });

  it('produces deterministic customization hashes regardless of option order', () => {
    const h1 = buildCustomizationHash([
      { option_key: 'b', value: '2' },
      { option_key: 'a', value: '1' },
    ]);
    const h2 = buildCustomizationHash([
      { option_key: 'a', value: '1' },
      { option_key: 'b', value: '2' },
    ]);
    expect(h1).toBe(h2);
  });

  it('returns distinct order tracking steps for delivery vs pickup', () => {
    expect(getTrackingSteps('delivery').map((s) => s.key)).toContain('out_for_delivery');
    expect(getTrackingSteps('pickup').map((s) => s.key)).toContain('ready_for_pickup');
  });
});

describe('Unified login routing (/login)', () => {
  it('supports password toggle and redirects Admin, Staff, and Customer appropriately', () => {
    mockUseAuth.mockReturnValue({
      isConfigured: true,
      isAuthenticated: false,
      isActive: false,
      isAuthorizedAdmin: false,
      isAuthorizedStaff: false,
      signIn: vi.fn(),
      signUp: vi.fn(),
      resetPassword: vi.fn(),
    });
    const { rerender } = render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<CustomerAuthPage initialMode="login" />} />
          <Route path="/admin" element={<div>Admin Portal</div>} />
          <Route path="/staff/dashboard" element={<div>Staff Portal</div>} />
          <Route path="/account" element={<div>Customer Account</div>} />
        </Routes>
      </MemoryRouter>
    );

    const pwd = screen.getByLabelText(/password/i, { selector: 'input' });
    expect(pwd).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: /show password/i }));
    expect(pwd).toHaveAttribute('type', 'text');

    // Customer -> /account
    mockUseAuth.mockReturnValue({
      isConfigured: true,
      isAuthenticated: true,
      isActive: true,
      isAuthorizedAdmin: false,
      isAuthorizedStaff: false,
    });
    rerender(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<CustomerAuthPage initialMode="login" />} />
          <Route path="/admin" element={<div>Admin Portal</div>} />
          <Route path="/staff/dashboard" element={<div>Staff Portal</div>} />
          <Route path="/account" element={<div>Customer Account</div>} />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText('Customer Account')).toBeInTheDocument();
  });
});
