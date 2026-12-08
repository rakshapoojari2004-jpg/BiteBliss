import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { StoreProvider } from './context/StoreContext';
import { CartProvider } from './context/CartContext';
import { WishlistProvider } from './context/WishlistContext';
import { ToastProvider } from './context/ToastContext';
import { ProtectedAdminRoute, ProtectedCustomerRoute, ProtectedStaffRoute } from './routes/ProtectedRoute';

// Storefront Shell & Pages (Phase 2 Preserved)
import { StorefrontLayout } from './components/storefront/StorefrontLayout';
import { HomePage } from './pages/storefront/HomePage';
import { CatalogPage } from './pages/storefront/CatalogPage';
import { CollectionsPage } from './pages/storefront/CollectionsPage';
import { ProductDetailPage } from './pages/storefront/ProductDetailPage';
import { OffersPage } from './pages/storefront/OffersPage';
import { CartPage } from './pages/storefront/CartPage';
import { WishlistPage } from './pages/storefront/WishlistPage';
import { CustomerAuthPage } from './pages/storefront/CustomerAuthPage';
import { CheckoutPage } from './pages/storefront/CheckoutPage';
import { OrderConfirmationPage } from './pages/storefront/OrderConfirmationPage';
import { TrackOrderPage } from './pages/storefront/TrackOrderPage';
import { PrivacyPolicyPage } from './pages/storefront/PrivacyPolicyPage';
import { TermsAndConditionsPage } from './pages/storefront/TermsAndConditionsPage';
import { RefundPolicyPage } from './pages/storefront/RefundPolicyPage';
import { ShippingDeliveryPolicyPage } from './pages/storefront/ShippingDeliveryPolicyPage';
import { ContactUsPage } from './pages/storefront/ContactUsPage';

// Customer Account Pages (Phase 2 Preserved)
import { AccountLayout } from './pages/account/AccountLayout';
import { AccountDashboardPage } from './pages/account/AccountDashboardPage';
import { AccountProfilePage } from './pages/account/AccountProfilePage';
import { AccountAddressesPage } from './pages/account/AccountAddressesPage';
import { AccountOrdersPage } from './pages/account/AccountOrdersPage';
import { AccountOrderDetailPage } from './pages/account/AccountOrderDetailPage';

// Phase 3 Staff Operations Portal
import { StaffLayout } from './components/layout/StaffLayout';
import { StaffDashboardPage } from './pages/staffPanel/StaffDashboardPage';
import { StaffProfilePage } from './pages/staffPanel/StaffProfilePage';
import { StaffTasksPage } from './pages/staffPanel/StaffTasksPage';
import { StaffOrdersPage } from './pages/staffPanel/StaffOrdersPage';
import { StaffOrderDetailPage } from './pages/staffPanel/StaffOrderDetailPage';
import { StaffPreparationPage } from './pages/staffPanel/StaffPreparationPage';
import { StaffInventoryPage } from './pages/staffPanel/StaffInventoryPage';
import { StaffDeliveriesPage } from './pages/staffPanel/StaffDeliveriesPage';
import { StaffCustomersPage } from './pages/staffPanel/StaffCustomersPage';
import { StaffNotificationsPage } from './pages/staffPanel/StaffNotificationsPage';
import { StaffActivityPage } from './pages/staffPanel/StaffActivityPage';
import { StaffReportsPage } from './pages/staffPanel/StaffReportsPage';

// Phase 1 Admin Atelier Shell & Pages (Preserved)
import { AdminLayout } from './components/layout/AdminLayout';
import { UnauthorizedPage } from './pages/auth/UnauthorizedPage';
import { DashboardPage } from './pages/dashboard/DashboardPage';
import { CategoriesPage } from './pages/categories/CategoriesPage';
import { SuppliersPage } from './pages/suppliers/SuppliersPage';
import { ProductsPage } from './pages/products/ProductsPage';
import { ProductFormPage } from './pages/products/ProductFormPage';
import { InventoryPage } from './pages/inventory/InventoryPage';
import { OrdersPage } from './pages/orders/OrdersPage';
import { OrderDetailPage } from './pages/orders/OrderDetailPage';
import { PaymentsPage } from './pages/payments/PaymentsPage';
import { CustomersPage } from './pages/customers/CustomersPage';
import { CouponsPage } from './pages/coupons/CouponsPage';
import { BannersPage } from './pages/banners/BannersPage';
import { DeliveryPage } from './pages/delivery/DeliveryPage';
import { TaxSettingsPage } from './pages/settings/TaxSettingsPage';
import { SettingsPage } from './pages/settings/SettingsPage';
import { StaffPage } from './pages/staff/StaffPage';
import { NotificationsPage } from './pages/logs/NotificationsPage';
import { AuditLogsPage } from './pages/logs/AuditLogsPage';

function StaffLoginRedirect() {
  const location = useLocation();
  return <Navigate to="/login" state={{ from: location.state?.from || { pathname: '/staff/dashboard' } }} replace />;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <StoreProvider>
          <CartProvider>
            <WishlistProvider>
              <BrowserRouter>
                <Routes>
                  {/* Customer Storefront Routes */}
                  <Route element={<StorefrontLayout />}>
                    <Route path="/" element={<HomePage />} />
                    <Route path="/shop" element={<CatalogPage mode="shop" />} />
                    <Route path="/category/:slug" element={<CatalogPage mode="category" />} />
                    <Route path="/collections" element={<CollectionsPage />} />
                    <Route path="/collections/:slug" element={<CatalogPage mode="collection" />} />
                    <Route path="/product/:slug" element={<ProductDetailPage />} />
                    <Route path="/search" element={<CatalogPage mode="search" />} />
                    <Route path="/offers" element={<OffersPage />} />
                    <Route path="/track-order" element={<TrackOrderPage />} />
                    <Route path="/login" element={<CustomerAuthPage initialMode="login" />} />
                    <Route path="/register" element={<CustomerAuthPage initialMode="register" />} />
                    <Route path="/delivery-info" element={<ShippingDeliveryPolicyPage />} />
                    <Route path="/shipping-policy" element={<ShippingDeliveryPolicyPage />} />
                    <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
                    <Route path="/terms" element={<TermsAndConditionsPage />} />
                    <Route path="/terms-and-conditions" element={<TermsAndConditionsPage />} />
                    <Route path="/refund-policy" element={<RefundPolicyPage />} />
                    <Route path="/refund-and-cancellation" element={<RefundPolicyPage />} />
                    <Route path="/contact-us" element={<ContactUsPage />} />
                    <Route path="/contact" element={<ContactUsPage />} />

                    <Route element={<ProtectedCustomerRoute />}>
                      <Route path="/cart" element={<CartPage />} />
                      <Route path="/wishlist" element={<WishlistPage />} />
                      <Route path="/checkout" element={<CheckoutPage />} />
                      <Route path="/order-confirmation" element={<OrderConfirmationPage />} />
                      <Route path="/account" element={<AccountLayout />}>
                        <Route index element={<AccountDashboardPage />} />
                        <Route path="profile" element={<AccountProfilePage />} />
                        <Route path="addresses" element={<AccountAddressesPage />} />
                        <Route path="orders" element={<AccountOrdersPage />} />
                        <Route path="orders/:id" element={<AccountOrderDetailPage />} />
                      </Route>
                    </Route>
                  </Route>

                  {/* Phase 3 Staff Operations Portal */}
                  <Route path="/staff/login" element={<StaffLoginRedirect />} />
                  <Route element={<ProtectedStaffRoute />}>
                    <Route path="/staff" element={<StaffLayout />}>
                      <Route index element={<Navigate to="/staff/dashboard" replace />} />
                      <Route path="dashboard" element={<StaffDashboardPage />} />
                      <Route path="profile" element={<StaffProfilePage />} />
                      <Route element={<ProtectedStaffRoute requiredAnyPermissions={['tasks.view', 'tasks.manage']} />}>
                        <Route path="tasks" element={<StaffTasksPage />} />
                      </Route>
                      <Route element={<ProtectedStaffRoute requiredAnyPermissions={['orders.view', 'orders.manage']} />}>
                        <Route path="orders" element={<StaffOrdersPage />} />
                        <Route path="orders/:id" element={<StaffOrderDetailPage />} />
                      </Route>
                      <Route element={<ProtectedStaffRoute requiredAnyPermissions={['preparation.view', 'preparation.manage']} />}>
                        <Route path="preparation" element={<StaffPreparationPage />} />
                      </Route>
                      <Route element={<ProtectedStaffRoute requiredAnyPermissions={['inventory.view', 'inventory.adjust']} />}>
                        <Route path="inventory" element={<StaffInventoryPage />} />
                      </Route>
                      <Route element={<ProtectedStaffRoute requiredAnyPermissions={['deliveries.view', 'deliveries.manage', 'deliveries.assign']} />}>
                        <Route path="deliveries" element={<StaffDeliveriesPage />} />
                      </Route>
                      <Route element={<ProtectedStaffRoute requiredPermission="customers.view" />}>
                        <Route path="customers" element={<StaffCustomersPage />} />
                      </Route>
                      <Route element={<ProtectedStaffRoute requiredAnyPermissions={['notifications.view', 'staff_portal.access']} />}>
                        <Route path="notifications" element={<StaffNotificationsPage />} />
                      </Route>
                      <Route element={<ProtectedStaffRoute requiredAnyPermissions={['staff_activity.view_own', 'audit_logs.view']} />}>
                        <Route path="activity" element={<StaffActivityPage />} />
                      </Route>
                      <Route element={<ProtectedStaffRoute requiredAnyPermissions={['reports.operational.view', 'dashboard.view']} />}>
                        <Route path="reports" element={<StaffReportsPage />} />
                      </Route>
                    </Route>
                  </Route>

                  {/* Admin Authentication & Preserved Phase 1 Admin Panel Routes */}
                  <Route path="/admin/login" element={<Navigate to="/login" state={{ from: { pathname: '/admin' } }} replace />} />
                  <Route path="/unauthorized" element={<UnauthorizedPage />} />

                  <Route element={<ProtectedAdminRoute />}>
                    <Route path="/admin" element={<AdminLayout />}>
                      <Route element={<ProtectedAdminRoute requiredPermission="dashboard.view" />}>
                        <Route index element={<DashboardPage />} />
                      </Route>
                      <Route element={<ProtectedAdminRoute requiredPermission="categories.view" />}>
                        <Route path="categories" element={<CategoriesPage />} />
                      </Route>
                      <Route element={<ProtectedAdminRoute requiredPermission="suppliers.view" />}>
                        <Route path="suppliers" element={<SuppliersPage />} />
                      </Route>
                      <Route element={<ProtectedAdminRoute requiredPermission="products.view" />}>
                        <Route path="products" element={<ProductsPage />} />
                      </Route>
                      <Route element={<ProtectedAdminRoute requiredPermission="products.manage" />}>
                        <Route path="products/new" element={<ProductFormPage />} />
                      </Route>
                      <Route element={<ProtectedAdminRoute requiredPermission="products.view" />}>
                        <Route path="products/:id" element={<ProductFormPage />} />
                      </Route>
                      <Route element={<ProtectedAdminRoute requiredPermission="inventory.view" />}>
                        <Route path="inventory" element={<InventoryPage />} />
                      </Route>
                      <Route element={<ProtectedAdminRoute requiredPermission="orders.view" />}>
                        <Route path="orders" element={<OrdersPage />} />
                        <Route path="orders/:id" element={<OrderDetailPage />} />
                        <Route path="payments" element={<PaymentsPage />} />
                      </Route>
                      <Route element={<ProtectedAdminRoute requiredPermission="customers.view" />}>
                        <Route path="customers" element={<CustomersPage />} />
                      </Route>
                      <Route element={<ProtectedAdminRoute requiredPermission="coupons.view" />}>
                        <Route path="coupons" element={<CouponsPage />} />
                      </Route>
                      <Route element={<ProtectedAdminRoute requiredPermission="banners.view" />}>
                        <Route path="banners" element={<BannersPage />} />
                      </Route>
                      <Route element={<ProtectedAdminRoute requiredPermission="delivery.view" />}>
                        <Route path="delivery" element={<DeliveryPage />} />
                      </Route>
                      <Route element={<ProtectedAdminRoute requiredPermission="settings.view" />}>
                        <Route path="taxes" element={<TaxSettingsPage />} />
                        <Route path="settings" element={<SettingsPage />} />
                      </Route>
                      <Route element={<ProtectedAdminRoute requiredPermission="staff.view" />}>
                        <Route path="staff" element={<StaffPage />} />
                      </Route>
                      <Route element={<ProtectedAdminRoute requiredPermission="notifications.view" />}>
                        <Route path="notifications" element={<NotificationsPage />} />
                      </Route>
                      <Route element={<ProtectedAdminRoute requiredPermission="audit_logs.view" />}>
                        <Route path="audit-logs" element={<AuditLogsPage />} />
                      </Route>
                    </Route>
                  </Route>

                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </BrowserRouter>
            </WishlistProvider>
          </CartProvider>
        </StoreProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
