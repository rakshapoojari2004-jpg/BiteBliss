import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ProtectedAdminRoute } from '../routes/ProtectedRoute';

const mockUseAuth = vi.fn();
vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

function renderWithRoute(requiredPermission = null) {
  return render(
    <MemoryRouter initialEntries={['/admin/secret']}>
      <Routes>
        <Route path="/login" element={<div>Login View</div>} />
        <Route path="/unauthorized" element={<div>Unauthorized View</div>} />
        <Route element={<ProtectedAdminRoute requiredPermission={requiredPermission} />}>
          <Route path="/admin/secret" element={<div>Protected Content</div>} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

describe('ProtectedAdminRoute', () => {
  it('redirects unauthenticated users to /login', () => {
    mockUseAuth.mockReturnValue({
      loading: false,
      isAuthenticated: false,
      isAuthorizedAdmin: false,
      hasPermission: () => false,
    });
    renderWithRoute();
    expect(screen.getByText('Login View')).toBeInTheDocument();
  });

  it('redirects authenticated non-admin users to /unauthorized', () => {
    mockUseAuth.mockReturnValue({
      loading: false,
      isAuthenticated: true,
      isAuthorizedAdmin: false,
      hasPermission: () => false,
    });
    renderWithRoute();
    expect(screen.getByText('Unauthorized View')).toBeInTheDocument();
  });

  it('blocks authorized manager missing specific permission', () => {
    mockUseAuth.mockReturnValue({
      loading: false,
      isAuthenticated: true,
      isAuthorizedAdmin: true,
      hasPermission: () => false,
    });
    renderWithRoute('staff.manage');
    expect(screen.getByText('Unauthorized View')).toBeInTheDocument();
  });

  it('renders protected content when authorized and permitted', () => {
    mockUseAuth.mockReturnValue({
      loading: false,
      isAuthenticated: true,
      isAuthorizedAdmin: true,
      hasPermission: () => true,
    });
    renderWithRoute('dashboard.view');
    expect(screen.getByText('Protected Content')).toBeInTheDocument();
  });
});
