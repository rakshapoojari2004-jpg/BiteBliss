# DEVELOPMENT LOG — Bite & Bliss

**Last updated:** 2026-12-03

---

## 2026-12-03 (Afternoon) — Admin Panel & Consolidated Database Implementation
- **Work Completed:**
  - Inspected `ref/`, `.ai/`, and project root; documented non-Express architectural decision (`DEC-002`).
  - Authored consolidated 30-section `database_setup.sql` (29 RLS-protected tables, 9 enums, non-recursive `SECURITY DEFINER` helpers, 6 RPCs, 5 storage buckets, safe seeds, verification queries).
  - Implemented full React + Vite + Tailwind CSS Admin Panel (`src/`) covering Auth + Midnight Gold Layout + 15 admin modules + Vitest unit tests.
  - Installed Node.js `v22.23.5` (SHA-256 verified), fixed `postcss` version in `package.json` (`^8.4.49`), and ran `npm.cmd install` (236 packages installed).
- **Problems Encountered & Blockers:**
  - `ISS-002`: `&` in `C:\Bite & Bliss` breaks `cmd.exe` shim invocation in `npm.cmd test`.
  - `ISS-003`: Windows Application Control policy on this machine blocked `rollup.win32-x64-msvc.node` (`ERR_DLOPEN_FAILED`), preventing `vitest` and `vite build` execution in this environment.

## 2026-12-03 (15:42) — Live Supabase Client Connection & Schema Verification
- **Work Completed:**
  - Created `.env` with `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
  - Updated `src/services/supabaseClient.js`, `.env.example`, and `src/pages/auth/LoginPage.jsx` to support `VITE_SUPABASE_PUBLISHABLE_KEY` (with `VITE_SUPABASE_ANON_KEY` fallback).
  - Verified `@supabase/supabase-js@2.120.0` is installed and successfully queried `https://qlkpvczseggfrdujaeno.supabase.co` (`business_settings`, `profiles`, `roles`, `products`, `categories`, `inventory_items`, `orders`, `audit_logs`, and `get_my_access_profile` RPC all returned HTTP `200` with RLS active).
- **Note:** Preserved the full Bite & Bliss Admin Panel (`src/App.jsx` & `src/services/supabaseClient.js`) instead of overwriting it with Supabase's generic `todos` quickstart snippet.

## 2026-12-05 - Order Pipeline Hardening (Phase 1 Fallback)
- Verified live DB state: Phase 1 schema only. `place_customer_order`, `ensure_customer_profile`, `carts`, `staff_tasks` etc. are NOT yet installed (`database_phase2_migration.sql` / `database_phase3_migration.sql` still pending owner execution).
- Hardened `placeDirectPhase1Order` in `src/services/checkoutService.js`: customer records now deduplicated by email (not only `profile_id`), existing rows are updated/linked instead of duplicated, `customization_snapshot` is persisted on `order_items`, and `idempotency_key` duplicate protection is applied when the column exists.
- Extended the direct-insert fallback to guest checkouts that supply an email, so orders persist whenever table RLS permits.
- `npm test`: 9 files / 58 tests passed. `npm run build`: succeeded (1727 modules).
