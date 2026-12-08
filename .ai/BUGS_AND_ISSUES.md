# BUGS, GAPS & ISSUES — Bite & Bliss

**Last updated:** 2026-12-03

---

| ID | Category | Description | Impact / Expected vs Actual | Severity | Status |
|---|---|---|---|---|---|
| ISS-001 | Environment Blocker (Resolved for Node) | Node.js `v22.23.5` installed; `npm.cmd install` completed (`@supabase/supabase-js@2.120.0`). `git` remains unconfigured on PATH. | Resolved for Node/npm; Git still missing locally. | Low | Partially Resolved |
| ISS-002 | Path Ampersand Issue | Project folder path `c:\Bite & Bliss` contains `&`, causing `cmd.exe` shim resolution in `npm test` to split at `&` (`'Bliss\node_modules\.bin\' is not recognized`). | Breaks standard `npm test` / `npm run build` via `cmd.exe` shims unless path has no `&`. | Medium | Open |
| ISS-003 | System Policy Blocker | Windows Application Control policy blocked loading native `.node` binary: `C:\Bite & Bliss\node_modules\@rollup\rollup-win32-x64-msvc\rollup.win32-x64-msvc.node` (`ERR_DLOPEN_FAILED`). | Blocks running `vitest` and `vite build` on this host until Application Control permits signed/trusted dev binaries or builds run in a permitted environment. | High | Blocked (Host Policy) |
| ISS-004 | Missing Business Data | Product catalogue/prices, suppliers, PIN codes, delivery fees/slots, pickup address, GST registration/GSTIN, FSSAI, legal address, and contact info are not confirmed. | Left unconfigured (`NULL` / empty states) — never invented. | Medium | Open (Owner Input Needed) |
| ISS-005 | Database Execution (Resolved) | Verified live tables and RPCs exist on `https://qlkpvczseggfrdujaeno.supabase.co`. | Live schema present & RLS active. Ensure first Admin user is bootstrapped via Section 29 SQL. | Low | Resolved |
| ISS-006 | Reference Gap | Dune Desserts screenshot referenced in `ref/DESIGN.md` is not present in `ref/`. | Non-blocking. | Low | Documented |
| ISS-007 | Asset Observation | `ref/Bite & Bliss Gold Patisserie Emblem.png` has a white outer background around a dark circular medallion. | Framed inside `rounded-full overflow-hidden border` in `LoginPage.jsx` & `AdminLayout.jsx`. | Low | Mitigated in UI |
