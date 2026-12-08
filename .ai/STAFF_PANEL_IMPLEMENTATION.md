# STAFF PANEL IMPLEMENTATION — Bite & Bliss (Phase 3)

**Last updated:** 2026-12-04  
**Design Direction:** Midnight Gold Patisserie  
**Scope:** Dedicated Staff Operations Portal (`/staff/*`) + Admin Staff Provisioning (`/admin/staff`)

---

## 1. Database & Edge Function Additions

- **`database_phase3_migration.sql`:**
  - Additive columns on `orders`: `bakery_staff_id`, `preparation_notes`, `delivery_notes`, `cod_collected_by`, `cod_collected_at`.
  - New table: `public.staff_tasks` with RLS (`staff_tasks_view`, `staff_tasks_manage`) and `updated_at` trigger.
  - Granular permissions: `staff_portal.access`, `preparation.view`, `preparation.manage`, `deliveries.view`, `deliveries.manage`, `deliveries.assign`, `tasks.view`, `tasks.manage`, `reports.operational.view`, `staff_activity.view_own`.
  - Role-permission mappings for `admin`, `manager`, `bakery_staff`, `order_handler`, and `delivery_staff`.
  - Role-enforced `SECURITY DEFINER` RPCs: `get_active_staff_members()`, `staff_update_order_status(...)`, `staff_assign_order(...)`, `staff_collect_cod_payment(...)`, `staff_update_task_status(...)`, `get_staff_operational_report(...)`.
  - Least-privilege RLS updates for `orders`, `order_items`, `order_status_history`, `storage.objects` (`custom-cake-uploads`), `audit_logs` (own actor only), and `notifications`.
- **`supabase/functions/admin-provision-staff/index.ts`:**
  - Verifies caller JWT and `staff.manage` permission before calling `auth.admin.createUser` / `auth.admin.inviteUserByEmail` using server-only `SUPABASE_SERVICE_ROLE_KEY`.

---

## 2. Frontend Files Created & Updated

- **Admin Provisioning Extension:** `src/services/operationsService.js` (`provisionStaffAccount`), `src/pages/staff/StaffPage.jsx` (Create / Invite Staff modal).
- **Auth & Routing:** `src/context/AuthContext.jsx` (`isAuthorizedStaff`, `staffRoles`), `src/routes/ProtectedRoute.jsx` (`ProtectedStaffRoute`), `src/utils/orderTransitions.js` (`getStaffRoleAllowedNextStatuses`), `src/App.jsx` (`/staff/login` and `/staff/*` protected routes).
- **Staff Shell & Service:** `src/services/staffService.js`, `src/components/layout/StaffLayout.jsx`.
- **Staff Pages (`src/pages/staffPanel/`):**
  - `StaffLoginPage.jsx` (`/staff/login` — email, password, password visibility toggle, recovery link)
  - `StaffDashboardPage.jsx` (`/staff/dashboard`)
  - `StaffProfilePage.jsx` (`/staff/profile`)
  - `StaffTasksPage.jsx` (`/staff/tasks`)
  - `StaffOrdersPage.jsx` (`/staff/orders`)
  - `StaffOrderDetailPage.jsx` (`/staff/orders/:id`)
  - `StaffPreparationPage.jsx` (`/staff/preparation`)
  - `StaffInventoryPage.jsx` (`/staff/inventory`)
  - `StaffDeliveriesPage.jsx` (`/staff/deliveries`)
  - `StaffCustomersPage.jsx` (`/staff/customers`)
  - `StaffNotificationsPage.jsx` (`/staff/notifications`)
  - `StaffActivityPage.jsx` (`/staff/activity`)
  - `StaffReportsPage.jsx` (`/staff/reports`)
