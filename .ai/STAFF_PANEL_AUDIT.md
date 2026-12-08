# STAFF PANEL & MANAGEMENT SYSTEM AUDIT — Bite & Bliss (Phase 3 Pre-Authorization)

**Last updated:** 2026-12-04  
**Phase:** Phase 3 – Staff Panel and Management System (Pre-Authorization Audit)  
**Target Supabase Project:** `qlkpvczseggfrdujaeno.supabase.co`  
**Design Direction:** Midnight Gold Patisserie (`ref/DESIGN.md`, `tailwind.config.js`)  
**Scope Notice:** Audited against repository files (`database_setup.sql`, `database_phase2_migration.sql`, `src/*`, `.ai/*`, `ref/*`) and Phase 3 prompt Sections 1–4.2 (note: prompt text concludes at Section 4.2). No source code, schema, or configuration was modified during this audit.

---

## 1. Existing Completed Functionality (Phases 1 & 2 Baseline)

1. **Frontend & Tooling Foundation:**
   - React `18.3.1`, Vite `^4.3.4`, React Router DOM `7.1.5`, Tailwind CSS `3.4.17`, Lucide React `0.475.0`, `@supabase/supabase-js`, Vitest `3.0.5` (`package.json`), written in **JavaScript (`.js`/`.jsx`)**.
   - Midnight Gold Patisserie tokens (`tailwind.config.js`, `src/styles/index.css`) and `emblem.png` (`src/assets/emblem.png`).
   - Current test suite (`npm test`): 6 files, 29 tests passing; Vite build (`npm run build`) passing.
2. **Database Schema & RBAC Infrastructure (`database_setup.sql`):**
   - `public.app_role` enum already defines all 6 roles: `'admin'`, `'manager'`, `'bakery_staff'`, `'order_handler'`, `'delivery_staff'`, `'customer'`.
   - `public.roles` seeds all 6 roles (`is_staff_role = true` for `admin`, `manager`, `bakery_staff`, `order_handler`, `delivery_staff`).
   - Non-recursive `SECURITY DEFINER` helpers exist: `is_active_user()`, `has_role(text)`, `has_any_role(text[])`, `has_permission(text)`, and `get_my_access_profile()` (returns `{ profile, roles, permissions }`).
   - `orders.assigned_staff_id UUID REFERENCES public.profiles(id)` already exists on `public.orders`.
   - `orders_view` RLS already includes: `(public.has_role('delivery_staff') AND assigned_staff_id = auth.uid())`, and `order_items_view` mirrors that access for assigned `delivery_staff`.
   - `orderTransitions.js` already defines `ORDER_STATUS_META`, `ORDER_TRANSITIONS`, and `getAllowedNextStatuses(currentStatus, fulfilmentType)`.
   - `admin_adjust_inventory(...)`, `admin_update_order_status(...)`, `admin_manage_staff_role(...)`, and `log_admin_action(...)` `SECURITY DEFINER` RPCs exist.
3. **Admin Panel & Customer Storefront:**
   - Complete Admin Panel at `/admin/*` (including `/admin/staff` in `src/pages/staff/StaffPage.jsx` for assigning roles and toggling `is_active` on existing `profiles`).
   - Complete Customer Storefront at `/` (`src/pages/storefront/*`, `src/pages/account/*`) and additive `database_phase2_migration.sql` (note: live Supabase check showed `database_phase2_migration.sql` has not yet been executed in Supabase SQL Editor).
4. **Shared UI & Utilities Reusable for Phase 3:**
   - `src/components/common/UI.jsx` (`Button`, `StatusBadge`, `Card`, `LoadingState`, `EmptyState`, `ErrorBanner`, `Modal`, `ConfirmDialog`)
   - `src/components/forms/FormControls.jsx` (`FormField`, `Input`, `Select`, `Textarea`, `Toggle`)
   - `src/components/tables/DataTable.jsx`
   - `src/context/ToastContext.jsx`, `src/hooks/useConfirm.js`
   - `src/utils/formatters.js`, `src/utils/orderTransitions.js`, `src/services/supabaseClient.js`, `src/services/authService.js`

---

## 2. Partially Completed Functionality

| Area | What Exists in Repository | What Is Incomplete / Missing for Phase 3 |
|---|---|---|
| **Staff Roles & Permissions** | Roles `bakery_staff`, `order_handler`, `delivery_staff` exist in `roles` table; `StaffPage.jsx` displays them in Role Permission Matrix | **0 permissions** are granted to `bakery_staff`, `order_handler`, or `delivery_staff` in `role_permissions` (`database_setup.sql` Section 29). Missing granular staff permissions (`preparation.*`, `deliveries.*`, `tasks.*`, `reports.view`, `staff_activity.view`). |
| **Staff Account Provisioning (§4.2)** | `StaffPage.jsx` can assign/remove roles and activate/deactivate existing `profiles` via `admin_manage_staff_role` RPC | Admin Panel **cannot create or invite new staff accounts** directly because creating/inviting `auth.users` requires `SUPABASE_SERVICE_ROLE_KEY` on a server-side endpoint (Edge Function or Express), which does not exist yet (`StaffPage.jsx` lines 137–140). |
| **Authentication & Route Guards** | `AuthContext.jsx` loads `roles` & `permissions` for any user; `ProtectedAdminRoute` & `ProtectedCustomerRoute` exist | `AuthContext.jsx` only computes `isAuthorizedAdmin` (`['admin', 'manager']`). No `isAuthorizedStaff`, no `ProtectedStaffRoute`, no `/staff/*` routes in `src/App.jsx`, and `LoginPage.jsx` has no password visibility toggle. |
| **Order & Delivery Assignment** | `orders.assigned_staff_id` column exists; `orders_view` & `order_items_view` allow `delivery_staff` to `SELECT` assigned orders | No UI/RPC for Admin/Order Handler to assign `assigned_staff_id` to delivery or bakery staff; `order_status_history_view` blocks `delivery_staff`; `admin_update_order_status` requires `orders.manage` and does not restrict transitions per staff role; no COD collection update RPC (`cod_pending` → `cod_collected`). |
| **Inventory Operations** | `inventory_items`, `inventory_movements`, `admin_adjust_inventory` RPC, `InventoryPage.jsx` | Only `admin` and `manager` have `inventory.view` / `inventory.adjust`; staff inventory view/update permissions and staff-scoped UI at `/staff/inventory` do not exist. |
| **Notifications & Activity** | `notifications` (`recipient_user_id` column exists!) and `audit_logs` tables + admin pages | `notifications` RLS allows `recipient_user_id = auth.uid()`, which works per-user, but `log_admin_action` rejects non-admin/manager (`has_any_role(ARRAY['admin', 'manager'])`) and `audit_logs` is restricted to `audit_logs.view` (`admin` only). Staff activity & own-action logging need safe scoping. |

---

## 3. Missing Functionality

1. **Dedicated Staff Shell & Navigation (`/staff/*`):**
   - `StaffLayout` (Midnight Gold Patisserie sidebar/mobile drawer, permission-filtered nav items, unread notification indicator, sign-out to `/staff/login`).
   - `/staff/login` (Staff Login with email, password, **password visibility toggle**, validation, error handling, and role verification).
   - `/staff/dashboard` (role-tailored operational dashboard — preparation queue for `bakery_staff`, order verification queue for `order_handler`, assigned deliveries for `delivery_staff`, operational metrics for `manager`/`admin`).
   - `/staff/profile` (staff self-profile view/update for permitted fields + password update).
   - `/staff/tasks` (operational task board/assignments — requires a new `staff_tasks` table & RLS).
   - `/staff/orders` & `/staff/orders/:id` (permission-aware order list, item/customization/photo-cake inspection, role-constrained status transitions, staff assignment by authorized roles).
   - `/staff/preparation` (Bakery Staff kitchen queue: `confirmed` → `preparing` → `ready`, custom cake messages, eggless flags, photo cake previews from `custom-cake-uploads`, scheduled date/slot priority).
   - `/staff/inventory` (permission-aware stock levels, low-stock alerts, audited stock adjustments).
   - `/staff/deliveries` (Delivery Staff assigned deliveries, address & customer phone snapshot, delivery/COD collection status update, delivery notes).
   - `/staff/customers` (strictly permission-gated customer lookup for `order_handler` / `manager` / `admin` — never exposed to `bakery_staff` or `delivery_staff`).
   - `/staff/notifications` (staff member's own notifications + role alerts).
   - `/staff/activity` (staff member's own operational activity log / order & inventory actions).
   - `/staff/reports` (operational reports scoped by permission — e.g. daily production/fulfilment counts without exposing restricted store financials to non-managers).
2. **Backend Staff Provisioning Endpoint (Edge Function or Node.js/Express):**
   - Required to create/invite `auth.users` from `/admin/staff` securely without exposing `SUPABASE_SERVICE_ROLE_KEY` in the browser.
3. **Database Migration (`database_phase3_migration.sql`):**
   - Role permissions mapping for `bakery_staff`, `order_handler`, `delivery_staff`
   - `staff_tasks` table (and optional `order_assignments` / delivery tracking columns on `orders`)
   - Role-scoped `SECURITY DEFINER` RPCs (e.g., `staff_update_order_status`, `staff_assign_order`, `staff_record_cod_collection`, `log_staff_action`)
   - Least-privilege RLS policy updates for `order_status_history`, `custom-cake-uploads`, `notifications`, and `staff_tasks`.

---

## 4. Reusable Tables & Components

### 4.1 Reusable Database Tables
- `profiles`, `roles`, `user_roles`, `permissions`, `role_permissions`
- `orders`, `order_items`, `order_status_history`
- `products`, `product_variants`, `product_customization_options`, `categories`
- `inventory_items`, `inventory_movements`
- `customers`, `customer_addresses`
- `delivery_zones`, `delivery_slots`
- `notifications`, `audit_logs`

### 4.2 Reusable Frontend Modules
- `src/components/common/UI.jsx`, `src/components/forms/FormControls.jsx`, `src/components/tables/DataTable.jsx`
- `src/context/AuthContext.jsx` (extendable), `src/context/ToastContext.jsx`, `src/hooks/useConfirm.js`
- `src/utils/formatters.js`, `src/utils/orderTransitions.js`, `src/utils/validators.js`
- `src/services/supabaseClient.js`, `src/services/authService.js`, `src/services/inventoryService.js`, `src/services/commerceService.js`

---

## 5. Required Backend, Permission & Database Changes

### 5.1 Permission Matrix Additions (Proposed)
Add granular permissions in `permissions` and map them to roles in `role_permissions`:
- **New Permission Codes:**
  - `staff_portal.access` (granted to `admin`, `manager`, `bakery_staff`, `order_handler`, `delivery_staff`)
  - `preparation.view`, `preparation.manage` (kitchen production queue & `confirmed -> preparing -> ready`)
  - `deliveries.view`, `deliveries.manage`, `deliveries.assign`
  - `tasks.view`, `tasks.manage`
  - `reports.operational.view`
  - `staff_activity.view_own`
- **Role-to-Permission Boundaries (Least Privilege):**
  - **`bakery_staff`:** `staff_portal.access`, `preparation.view`, `preparation.manage`, `products.view`, `inventory.view`, `tasks.view`, `notifications.view`, `staff_activity.view_own` (NO customer PII/addresses, NO pricing/financial reports, NO coupons/settings/staff management).
  - **`order_handler`:** `staff_portal.access`, `orders.view`, `orders.manage`, `deliveries.assign`, `customers.view`, `inventory.view`, `tasks.view`, `tasks.manage`, `notifications.view`, `notifications.manage`, `reports.operational.view`, `staff_activity.view_own` (NO `staff.manage`, `settings.manage`, `taxes`, `audit_logs.view`).
  - **`delivery_staff`:** `staff_portal.access`, `deliveries.view`, `deliveries.manage`, `tasks.view`, `notifications.view`, `staff_activity.view_own` (ONLY sees orders where `assigned_staff_id = auth.uid()`, plus delivery address/contact snapshot on those assigned orders; NO bulk customer directory, NO product/coupon/settings/inventory mutation).
  - **`manager` & `admin`:** Retain all Phase 1 permissions plus new staff operational/assignment permissions.

### 5.2 Required Database Changes (`database_phase3_migration.sql`)
1. **New Table `public.staff_tasks`:** `id UUID PK`, `title`, `description`, `assigned_to -> profiles`, `assigned_by -> profiles`, `related_order_id -> orders`, `task_type` (`preparation`, `verification`, `delivery`, `inventory`, `general`), `priority` (`low`, `normal`, `high`, `urgent`), `status` (`pending`, `in_progress`, `completed`, `cancelled`), `due_at`, `completed_at`, `created_at`, `updated_at`.
2. **Additive Columns on `public.orders`:** `bakery_staff_id UUID REFERENCES public.profiles(id)`, `preparation_notes TEXT`, `delivery_notes TEXT`, `cod_collected_by UUID REFERENCES public.profiles(id)`, `cod_collected_at TIMESTAMPTZ`.
3. **RLS Policy Updates:**
   - `orders_view` & `order_items_view`: Allow `bakery_staff` (`preparation.view`) to view active preparation orders (`confirmed`, `preparing`, `ready`, `placed` if configured), and keep `delivery_staff` strictly scoped to `assigned_staff_id = auth.uid()`.
   - `order_status_history_view`: Allow `delivery_staff` for `assigned_staff_id = auth.uid()` and `bakery_staff` for preparation orders.
   - `storage.objects` (`custom-cake-uploads`): Allow `bakery_staff` (`preparation.view`) to read uploaded custom-cake reference photos.
   - `audit_logs`: Allow staff to `SELECT` only their own `actor_user_id = auth.uid()` rows via `staff_activity.view_own` (or dedicated RPC `get_my_staff_activity()`), keeping full `audit_logs` restricted to `admin`.
4. **Role-Enforced `SECURITY DEFINER` RPCs:**
   - `staff_update_order_status(p_order_id, p_new_status, p_note)`: Enforces allowed transitions **per role** (`bakery_staff` only `confirmed -> preparing -> ready`; `delivery_staff` only `out_for_delivery -> completed / delivery_failed` when `assigned_staff_id = auth.uid()`; `order_handler`/`manager`/`admin` per `orders.manage` transition map) and records `order_status_history` + `audit_logs` + customer/admin `notifications`.
   - `staff_assign_order(p_order_id, p_delivery_staff_id, p_bakery_staff_id)`: Requires `deliveries.assign` / `orders.manage`, verifies target user holds active staff role, updates `orders`, logs `audit_logs`, and notifies assigned staff.
   - `staff_collect_cod_payment(p_order_id, p_note)`: Requires `deliveries.manage` or `orders.manage`, verifies `assigned_staff_id = auth.uid()` for `delivery_staff`, verifies `payment_method = 'cod'` and `payment_status = 'cod_pending'`, updates `payment_status = 'cod_collected'` with timestamp/actor and audit entry.
   - `staff_update_task_status(p_task_id, p_status, p_note)`: Allows assignee (`assigned_to = auth.uid()`) or `tasks.manage` to progress tasks.

### 5.3 Backend API for Staff Account Provisioning (§4.2)
- Currently, **no Express server or Supabase Edge Function exists** in the repository (`DEC-002`).
- **Recommendation:** Implement a **Supabase Edge Function** (`supabase/functions/admin-provision-staff/index.ts`) — or a minimal Express endpoint if the owner prefers hosting Node.js — that:
  1. Verifies the caller's Supabase JWT and confirms `has_permission('staff.manage')` (`admin` role).
  2. Calls `supabaseAdmin.auth.admin.createUser(...)` or `supabaseAdmin.auth.admin.inviteUserByEmail(...)` using server-only `SUPABASE_SERVICE_ROLE_KEY`.
  3. Assigns initial staff role(s) in `public.user_roles` and logs `staff.created` / `staff.invited` in `public.audit_logs`.
- **Important Constraint:** Without deploying an Edge Function (with `SUPABASE_SERVICE_ROLE_KEY` configured in Supabase Secrets) or a server-side Express service, frontend code alone **cannot** securely call `auth.admin.createUser` / `inviteUserByEmail`.

---

## 6. Security Risks & Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| **Exposing `SUPABASE_SERVICE_ROLE_KEY` in Vite frontend** | Full RLS bypass compromise | **Never** place service-role key in `.env` or `src/`. Staff creation/invitation must live exclusively in an Edge Function or Express backend verifying `staff.manage`. |
| **Customer Self-Escalation or Role Tampering** | Customer accessing `/staff/*` | `ProtectedStaffRoute` checks `isAuthorizedStaff` (`roles` in staff roles & `is_active = true`); `user_roles` has no client `INSERT`/`UPDATE` policy; all RPCs verify `has_permission(...)` / `has_role(...)`. |
| **Over-broad Order/Customer Exposure to Kitchen or Delivery Staff** | Privacy leak (bulk customer emails/phones/notes) | `bakery_staff` has no `customers.view`; `delivery_staff` RLS restricts `orders`, `order_items`, and `order_status_history` strictly to `assigned_staff_id = auth.uid()`. |
| **Unauthorized Status or Payment Manipulation** | Delivery/bakery staff cancelling/refunding orders or marking online orders paid | `staff_update_order_status` enforces a per-role state transition whitelist; `staff_collect_cod_payment` only allows `cod_pending -> cod_collected` for `payment_method = 'cod'`. |
| **Route Collision Across 3 Portals** | Breaking Admin or Customer flows | Keep `/admin/*` (and `/admin/login`), `/` customer storefront (and `/login`), and isolate Staff Panel under `/staff/*` (with `/staff/login` and `/staff/dashboard`). |

---

## 7. Dependencies & Blockers

1. **Owner Authorization:** Required before writing any Phase 3 code or SQL migrations.
2. **Phase 2 SQL Migration Status:** Live check shows `database_phase2_migration.sql` has not yet been executed on `qlkpvczseggfrdujaeno.supabase.co`. Any Phase 3 migration (`database_phase3_migration.sql`) should follow `database_phase2_migration.sql` cleanly (or remain additive to `database_setup.sql`).
3. **Staff Provisioning Runtime Choice:** Owner confirmation needed on whether to use a **Supabase Edge Function** (recommended with current serverless architecture) or introduce a **Node.js + Express** service for `auth.admin.createUser` / `inviteUserByEmail`.
4. **Prompt Completeness Note:** The supplied Phase 3 prompt text ends at Section 4.2 (`- Assign roles.`). If additional detailed specifications exist for Sections 5+ (e.g., specific KPIs for `/staff/reports`, delivery proof photo requirements, or task auto-generation rules), please provide them upon authorization.

---

## 8. Proposed Implementation Plan (Pending Owner Authorization)

1. **Stage 1 — Database & Backend Security:** Author `database_phase3_migration.sql` (permissions, role mappings, `staff_tasks`, order assignment/COD columns, least-privilege RLS, role-checked RPCs) + `admin-provision-staff` Supabase Edge Function + Admin `StaffPage.jsx` "Invite / Create Staff" modal.
2. **Stage 2 — Staff Auth, Context & Routing:** Extend `AuthContext.jsx` (`isAuthorizedStaff`, `staffRoles`), add `ProtectedStaffRoute`, build `StaffLoginPage.jsx` (with password visibility toggle) and `StaffLayout.jsx` (permission-aware Midnight Gold sidebar/drawer).
3. **Stage 3 — Core Operational Modules:** Build `/staff/dashboard`, `/staff/profile`, `/staff/tasks`, `/staff/orders`, `/staff/orders/:id`, `/staff/preparation`.
4. **Stage 4 — Fulfilment, Inventory & Oversight Modules:** Build `/staff/inventory`, `/staff/deliveries`, `/staff/customers` (permission-gated), `/staff/notifications`, `/staff/activity`, `/staff/reports`.
5. **Stage 5 — Verification & Regression:** Write Vitest unit/permission/security tests for all staff role boundaries, run `npm test` and `npm run build`, verify zero regressions on Phase 1 Admin (`/admin/*`) and Phase 2 Storefront (`/`), and update `.ai/` documentation.
