# SYSTEM ARCHITECTURE — Bite & Bliss (Admin Panel & Database Phase)

**Last updated:** 2026-12-03  
**Phase Scope:** Admin Panel + Consolidated Supabase PostgreSQL Foundation

---

## 1. Architectural Decision: React + Vite + Supabase (No Separate Express Layer in This Phase)

Per Prompt §2, we evaluated whether a separate Node.js + Express backend is required during the **Admin Panel and Database Development** phase:

- **Decision:** **No separate Express server in this phase.**
- **Reasoning:**
  1. All excluded features that require server-held third-party secrets (Razorpay order creation, HMAC signature verification, webhook ingestion) are explicitly deferred to a later phase.
  2. Supabase Auth provides secure identity management (`auth.users`) with JWT sessions.
  3. PostgreSQL **Row Level Security (RLS)** combined with `SECURITY DEFINER` RPC functions (`adjust_inventory_stock`, `update_order_status`, `assign_staff_role`, `log_admin_action`) enforces role/permission authorization, atomic transactions, immutable audit logs, and price/stock constraints directly in the database.
  4. Never introducing an unnecessary backend layer keeps deployment simple, eliminates duplicated validation servers, and avoids holding a `SUPABASE_SERVICE_ROLE_KEY` unnecessarily.
  5. **Future extensibility:** When Razorpay payment integration or automated staff account provisioning (`auth.admin.createUser`) is added in the next phase, an Express REST API or Supabase Edge Functions can be layered in cleanly without rewriting the database schema.

```text
+-------------------------------------------------------------------+
|              Admin Panel SPA (React + Vite + Tailwind)            |
|  - Midnight Gold Patisserie Theme   - Protected Routes (Auth/RBAC)|
|  - @supabase/supabase-js (Anon Key + User Session JWT only)       |
+---------------------------------+---------------------------------+
                                  | HTTPS (JWT Bearer Token)
                                  v
+-------------------------------------------------------------------+
|                        Supabase Platform                          |
|  +------------------------+  +----------------------------------+ |
|  |     Supabase Auth      |  |         Supabase Storage         | |
|  |  - auth.users (JWT)    |  |  - brand-assets (public read)    | |
|  |  - Password recovery   |  |  - category-images (public read) | |
|  +-----------+------------+  |  - product-images (public read)  | |
|              |               |  - banner-images (public read)   | |
|              v               |  - custom-cake-uploads (private) | |
|  +--------------------------------------------------------------+ |
|  |                 PostgreSQL Database + RLS                    | |
|  |  - 28+ Normalized Tables      - Non-recursive Security Funcs | |
|  |  - Explicit Role Permissions  - Atomic RPCs & Audit Triggers | |
|  +--------------------------------------------------------------+ |
+-------------------------------------------------------------------+
```

---

## 2. Authentication & Authorization Flow

### 2.1 Authentication (Supabase Auth)
1. Admin/Manager signs in via `supabase.auth.signInWithPassword({ email, password })`.
2. Password recovery uses `supabase.auth.resetPasswordForEmail(email, { redirectTo })`.
3. `AuthContext` subscribes to `supabase.auth.onAuthStateChange`, loads the linked `profiles` row (`is_active`), active roles (`user_roles -> roles`), and resolved permissions (`role_permissions -> permissions`).
4. If `profiles.is_active === false` or the user lacks `admin` / `manager` role, the UI blocks access to `/admin/*` and signs out or displays an Unauthorized view, while Supabase RLS rejects every admin table query at the database level.
5. **First Admin Bootstrap:** No public signup grants Admin privileges. The owner creates the first user in Supabase Authentication (Dashboard) and executes the documented bootstrap SQL block in `database_setup.sql` (or Supabase SQL Editor) to assign the `admin` role.

### 2.2 Role & Permission Model
- **Roles prepared in DB:** `admin`, `manager`, `bakery_staff`, `order_handler`, `delivery_staff`, `customer`.
- **Active in Admin Panel UI (this phase):** `admin` and `manager`.
- **Explicit Permissions (`permissions` table):**
  - `dashboard.view`
  - `products.view`, `products.manage`
  - `categories.view`, `categories.manage`
  - `suppliers.view`, `suppliers.manage`
  - `inventory.view`, `inventory.adjust`
  - `orders.view`, `orders.manage`
  - `customers.view`, `customers.manage`
  - `coupons.view`, `coupons.manage`
  - `banners.view`, `banners.manage`
  - `delivery.view`, `delivery.manage`
  - `settings.view`, `settings.manage` (includes brand profile & tax config)
  - `staff.view`, `staff.manage`
  - `audit_logs.view`
  - `notifications.view`, `notifications.manage`

### 2.3 Role Access Summary (Admin vs Manager)
- **Admin:** All permissions above (full system, settings, tax config, staff roles, audit logs, coupons, banners, delivery, products, categories, suppliers, inventory, orders, customers).
- **Manager:** Operational permissions (`dashboard.view`, `products.*`, `categories.*`, `suppliers.*`, `inventory.*`, `orders.*`, `customers.view`, `coupons.view`, `banners.view`, `delivery.view`, `notifications.view`). Restricted from changing staff roles (`staff.manage`), business/tax settings (`settings.manage`), and viewing/modifying system audit logs unless explicitly granted.

---

## 3. Storage Architecture
- **Buckets prepared in `database_setup.sql`:**
  - `product-images` (public read, admin/manager write/delete, image MIME + 5 MB limit)
  - `category-images` (public read, admin/manager write/delete, image MIME + 5 MB limit)
  - `brand-assets` (public read, admin write/delete, image MIME + 5 MB limit)
  - `banner-images` (public read, admin/manager write/delete, image MIME + 5 MB limit)
  - `custom-cake-uploads` (**private**, future customer/staff access only)
- Note: Product image metadata (`storage_path`, `image_url`, `alt_text`, `display_order`, `is_primary`) lives in PostgreSQL `product_images`.

---

## 4. Planned Frontend Structure (`src/`)

```text
src/
├── assets/                 # Local emblem copy / fallback graphics
├── components/
│   ├── common/             # Button, Badge, Modal, ConfirmDialog, Toast, EmptyState, LoadingState, ErrorBanner
│   ├── layout/             # AdminLayout, Sidebar, MobileDrawer, Header, Breadcrumbs
│   ├── forms/              # FormField, Input, Select, Textarea, Switch, DateInput, ImageUploader
│   └── tables/             # DataTable, Pagination, SearchFilterBar, StatusBadge
├── context/
│   ├── AuthContext.jsx     # Session, profile, roles, permissions, hasPermission()
│   └── ToastContext.jsx    # Accessible notifications
├── hooks/
│   ├── useAsyncAction.js
│   └── useConfirm.js
├── routes/
│   ├── ProtectedRoute.jsx
│   └── AdminRoutes.jsx
├── services/
│   ├── supabaseClient.js   # Single Supabase client (VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY)
│   ├── authService.js
│   ├── dashboardService.js
│   ├── categoryService.js
│   ├── productService.js
│   ├── supplierService.js
│   ├── inventoryService.js
│   ├── taxService.js
│   ├── couponService.js
│   ├── orderService.js
│   ├── customerService.js
│   ├── staffService.js
│   ├── bannerService.js
│   ├── deliveryService.js
│   ├── settingsService.js
│   ├── notificationService.js
│   ├── auditService.js
│   └── storageService.js
├── pages/
│   ├── auth/               # LoginPage, ForgotPasswordPage, UnauthorizedPage
│   ├── dashboard/          # DashboardPage
│   ├── categories/         # CategoriesPage
│   ├── products/           # ProductsPage, ProductFormPage (images, variants, customizations)
│   ├── suppliers/          # SuppliersPage
│   ├── inventory/          # InventoryPage (stock levels + movement history modal)
│   ├── orders/             # OrdersPage, OrderDetailPage
│   ├── customers/          # CustomersPage, CustomerDetailPage
│   ├── coupons/            # CouponsPage
│   ├── banners/            # BannersPage
│   ├── delivery/           # DeliverySettingsPage (zones & slots)
│   ├── staff/              # StaffPage (profiles, role assignment, permissions view)
│   ├── settings/           # BusinessSettingsPage (store, brand, pricing/tax config)
│   └── logs/               # NotificationsPage, AuditLogsPage
├── utils/
│   ├── formatters.js       # INR currency formatter, dates, slugify
│   ├── validators.js       # Form & price/MRP/discount validators
│   └── orderTransitions.js # Allowed order status transition map
├── styles/
│   └── index.css           # Tailwind directives + Midnight Gold CSS variables
├── App.jsx
└── main.jsx
```
