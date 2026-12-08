# TESTING PLAN & LOG — Bite & Bliss

**Last updated:** 2026-12-03

---

## 1. Executed Checks (Observed Results)

| Check ID | Scope | Method | Result | Notes |
|---|---|---|---|---|
| CHK-001 | SQL Schema & RLS Coverage | Python static parser on `database_setup.sql` | **Passed** | 30 sections present; 29/29 `public` tables have `ENABLE ROW LEVEL SECURITY`; 0 duplicate policy names |
| CHK-002 | React <-> SQL Schema Sync | Python static audit across `src/` & `database_setup.sql` | **Passed** | 0 broken relative imports; 0 unknown `.from()` tables; 0 unknown `.rpc()` calls; 0 mismatched storage buckets; 0 diff between `orderTransitions.js` and `public.order_status` enum |
| CHK-003 | Package Installation | `npm.cmd install` (Node `v22.23.5`) | **Passed** | 236 packages installed; `@supabase/supabase-js@2.120.0` verified |
| CHK-004 | Live Supabase Connectivity & Schema Check | Node script querying `https://qlkpvczseggfrdujaeno.supabase.co` with `VITE_SUPABASE_PUBLISHABLE_KEY` | **Passed** | `business_settings`, `profiles`, `roles`, `products`, `categories`, `inventory_items`, `orders`, `audit_logs`, and `get_my_access_profile` RPC all returned HTTP `200` with `error: null` and RLS preventing anonymous data leakage (`[]` / `null`) |
| CHK-005 | Vitest Unit Tests (`npm test`) | `npm.cmd test` & `node.exe .\node_modules\vitest\vitest.mjs run` | **Blocked** | `cmd.exe` shim failed due to `&` in `C:\Bite & Bliss`; direct `node.exe` execution blocked by Windows Application Control (`ERR_DLOPEN_FAILED` on `rollup.win32-x64-msvc.node`) |
| CHK-006 | Vite Production Build | `node.exe .\node_modules\vite\bin\vite.js build` | **Blocked** | Same Windows Application Control policy blocks Rollup native `.node` binary |

## 2. Written Automated Unit Tests (Awaiting Permitted Runtime)
- [src/tests/validators.test.js](file:///c:/Bite%20&%20Bliss/src/tests/validators.test.js)
- [src/tests/orderTransitions.test.js](file:///c:/Bite%20&%20Bliss/src/tests/orderTransitions.test.js)
- [src/tests/ProtectedRoute.test.jsx](file:///c:/Bite%20&%20Bliss/src/tests/ProtectedRoute.test.jsx)
