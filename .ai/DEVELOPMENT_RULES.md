# DEVELOPMENT RULES — Bite & Bliss

**Last updated:** 2026-12-03

---

## 1. Phase Scope & Integrity
1. Strictly respect the active phase scope (**Admin Panel & Database Development**). Do not build customer storefront pages, cart/checkout UI, separate staff panel, or Razorpay integration in this phase.
2. Never invent business data: no fabricated products, prices, ingredients, allergens, GSTINs, tax rates, invoice numbers, postal codes, delivery fees, or fake dashboard numbers.
3. Never insert fake users into `auth.users` via SQL.
4. Never claim `database_setup.sql` has been executed in Supabase until the user executes it.
5. Never mark features complete or report tests as passing without running them.

## 2. Database & SQL Rules
- Consolidate the entire database setup into a single ordered file: `database_setup.sql`.
- Use PostgreSQL `NUMERIC(12, 2)` for all monetary fields (never `FLOAT`/`REAL`).
- Use `TIMESTAMPTZ` for all timestamps and `UUID` primary keys for core entities.
- Store historical snapshots on `orders`, `order_items`, `order_status_history`, `invoices`, and `invoice_items`.
- Enable Row Level Security (RLS) on every client-accessible table.
- Use `SECURITY DEFINER` helper functions with `SET search_path = public` to avoid recursive RLS policies.
- Audit logs (`audit_logs`) and `inventory_movements` are append-only; no `UPDATE` or `DELETE` policies for normal clients.

## 3. Frontend & Security Rules
- Use **React + Vite + JavaScript + Tailwind CSS + `@supabase/supabase-js`**.
- Never expose `SUPABASE_SERVICE_ROLE_KEY` in frontend code or `.env`. Only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` belong in frontend config.
- Keep React forms, service payloads, and column names strictly synchronized with `database_setup.sql`.
- Validate forms on the client AND enforce constraints + RLS + RPC checks in PostgreSQL.
- Require confirmation dialogs for destructive or deactivation actions.
- Support loading, empty, error, and toast feedback states on every admin module.
- Follow `ref/DESIGN.md` Midnight Gold Patisserie tokens, typography (`Cormorant Garamond` + `DM Sans`), WCAG 2.2 AA contrast, keyboard accessibility, and mobile responsiveness.

## 4. Documentation Rules
- Read `.ai/CURRENT_STATE.md` before starting work.
- Update `.ai/CURRENT_STATE.md`, `.ai/PROGRESS.md`, `.ai/TASKS.md`, `.ai/FILE_MAP.md`, `.ai/DEVELOPMENT_LOG.md`, and `.ai/TESTING.md` after every meaningful milestone.
