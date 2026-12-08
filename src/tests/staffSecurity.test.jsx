import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ProtectedStaffRoute } from '../routes/ProtectedRoute';
import { StaffLoginPage } from '../pages/staffPanel/StaffLoginPage';
import { getStaffRoleAllowedNextStatuses } from '../utils/orderTransitions';

const mockUseAuth = vi.fn();
vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

function renderStaffRoute({ requiredPermission = null, requiredAnyPermissions = null } = {}) {
  return render(
    <MemoryRouter initialEntries={['/staff/secret']}>
      <Routes>
        <Route path="/staff/login" element={<div>Staff Login View</div>} />
        <Route path="/unauthorized" element={<div>Unauthorized View</div>} />
        <Route
          element={
            <ProtectedStaffRoute
              requiredPermission={requiredPermission}
              requiredAnyPermissions={requiredAnyPermissions}
            />
          }
        >
          <Route path="/staff/secret" element={<div>Staff Protected Content</div>} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe('ProtectedStaffRoute', () => {
  it('redirects unauthenticated users to /staff/login', () => {
    mockUseAuth.mockReturnValue({
      loading: false,
      isAuthenticated: false,
      isAuthorizedStaff: false,
      hasPermission: () => false,
    });
    renderStaffRoute();
    expect(screen.getByText('Staff Login View')).toBeInTheDocument();
  });

  it('blocks customers or deactivated users to /unauthorized', () => {
    mockUseAuth.mockReturnValue({
      loading: false,
      isAuthenticated: true,
      isAuthorizedStaff: false,
      hasPermission: () => false,
    });
    renderStaffRoute();
    expect(screen.getByText('Unauthorized View')).toBeInTheDocument();
  });

  it('blocks staff missing required permission', () => {
    mockUseAuth.mockReturnValue({
      loading: false,
      isAuthenticated: true,
      isAuthorizedStaff: true,
      hasPermission: (perm) => perm === 'preparation.view',
    });
    renderStaffRoute({ requiredPermission: 'customers.view' });
    expect(screen.getByText('Unauthorized View')).toBeInTheDocument();
  });

  it('allows authorized staff matching any required permission', () => {
    mockUseAuth.mockReturnValue({
      loading: false,
      isAuthenticated: true,
      isAuthorizedStaff: true,
      hasPermission: (perm) => perm === 'preparation.view',
    });
    renderStaffRoute({ requiredAnyPermissions: ['preparation.view', 'preparation.manage'] });
    expect(screen.getByText('Staff Protected Content')).toBeInTheDocument();
  });
});

describe('StaffLoginPage', () => {
  it('toggles password visibility via eye button', () => {
    mockUseAuth.mockReturnValue({
      isConfigured: true,
      isAuthenticated: false,
      isAuthorizedStaff: false,
      signIn: vi.fn(),
      resetPassword: vi.fn(),
    });
    render(
      <MemoryRouter>
        <StaffLoginPage />
      </MemoryRouter>
    );

    const passwordInput = screen.getByLabelText(/password/i, { selector: 'input' });
    expect(passwordInput).toHaveAttribute('type', 'password');

    const toggleBtn = screen.getByRole('button', { name: /show password/i });
    fireEvent.click(toggleBtn);
    expect(passwordInput).toHaveAttribute('type', 'text');

    fireEvent.click(screen.getByRole('button', { name: /hide password/i }));
    expect(passwordInput).toHaveAttribute('type', 'password');
  });
});

describe('getStaffRoleAllowedNextStatuses', () => {
  it('restricts bakery staff strictly to confirmed -> preparing -> ready', () => {
    expect(
      getStaffRoleAllowedNextStatuses({
        currentStatus: 'confirmed',
        canManagePreparation: true,
      })
    ).toEqual(['preparing']);

    expect(
      getStaffRoleAllowedNextStatuses({
        currentStatus: 'preparing',
        canManagePreparation: true,
      })
    ).toEqual(['ready']);

    expect(
      getStaffRoleAllowedNextStatuses({
        currentStatus: 'ready',
        canManagePreparation: true,
      })
    ).toEqual([]);
  });

  it('restricts delivery staff strictly to assigned delivery orders', () => {
    expect(
      getStaffRoleAllowedNextStatuses({
        currentStatus: 'out_for_delivery',
        fulfilmentType: 'delivery',
        canManageDeliveries: true,
        isAssignedDeliveryStaff: false,
      })
    ).toEqual([]);

    expect(
      getStaffRoleAllowedNextStatuses({
        currentStatus: 'out_for_delivery',
        fulfilmentType: 'delivery',
        canManageDeliveries: true,
        isAssignedDeliveryStaff: true,
      })
    ).toEqual(['completed', 'delivery_failed']);
  });
});
