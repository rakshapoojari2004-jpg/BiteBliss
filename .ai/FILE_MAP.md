# FILE MAP — Bite & Bliss

**Last updated:** 2026-12-04

---

## Root, SQL & Edge Functions
| Path | Purpose | Status |
|---|---|---|
| `database_setup.sql` | Phase 1 consolidated Supabase PostgreSQL setup script | Executed on Supabase |
| `database_phase2_migration.sql` | Phase 2 customer storefront additive migration | Pending Owner SQL Execution |
| `database_phase3_migration.sql` | Phase 3 staff panel additive migration (permissions, `staff_tasks`, role RPCs & RLS) | Pending Owner SQL Execution |
| `supabase/functions/admin-provision-staff/index.ts` | Server-side staff account creation/invite Edge Function | Created (Pending Deployment) |

## Frontend (`src/`)
| Path | Purpose |
|---|---|
| `src/App.jsx`, `src/routes/ProtectedRoute.jsx`, `src/context/AuthContext.jsx` | Unified separation of Customer (`/`), Staff (`/staff/*`), and Admin (`/admin/*`) routes & RBAC guards |
| `src/services/staffService.js`, `src/services/operationsService.js` | Staff tasks, orders, prep, deliveries, COD, operational reports, activity, notifications, and staff provisioning |
| `src/components/layout/StaffLayout.jsx` | Permission-filtered Staff Operations shell (Midnight Gold Patisserie) |
| `src/pages/staffPanel/*` | `StaffLoginPage`, `StaffDashboardPage`, `StaffProfilePage`, `StaffTasksPage`, `StaffOrdersPage`, `StaffOrderDetailPage`, `StaffPreparationPage`, `StaffInventoryPage`, `StaffDeliveriesPage`, `StaffCustomersPage`, `StaffNotificationsPage`, `StaffActivityPage`, `StaffReportsPage` |
| `src/pages/staff/StaffPage.jsx` | Admin Staff & Role Management extended with Create/Invite Staff modal |
| `src/pages/storefront/*`, `src/pages/account/*` | Phase 2 Customer Storefront & Account pages |
| `src/pages/*` (Admin modules) | Preserved Phase 1 Admin Atelier modules |
| `src/tests/*` | `orderTransitions.test.js`, `validators.test.js`, `ProtectedRoute.test.jsx`, `pricing.test.js`, `storefrontSecurity.test.jsx`, `cartAndWishlist.test.jsx`, `staffSecurity.test.jsx` |
