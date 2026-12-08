# DECISIONS & CLARIFICATION LOG — Bite & Bliss

**Last updated:** 2026-12-03

---

## 1. Architecture & Technical Decisions

| ID | Topic | Decision | Alternatives Considered | Rationale | Status |
|----|-------|----------|-------------------------|-----------|--------|
| DEC-001 | Frontend Stack | React + Vite + JavaScript + HTML + CSS + **Tailwind CSS** | Custom CSS only, Next.js | Matches Admin Panel prompt §2 & §26 (`React, Vite, JavaScript, Tailwind CSS`). | Adopted |
| DEC-002 | Separate Express Backend | **Omit Express API for Admin Panel & DB phase.** React communicates directly with Supabase (`Auth`, `PostgREST`, `RPC`, `Storage`). | Build separate `backend/` Express REST API now | No payment gateway webhooks or external private secrets exist in this phase. PostgreSQL RLS + `SECURITY DEFINER` RPCs enforce all RBAC, atomic inventory movements, and audit logs cleanly without an extra server layer. Express (or Edge Functions) can be added in the future Payment/Webhook phase. | Adopted (Documented) |
| DEC-003 | Database, Auth & Storage | Supabase (PostgreSQL + Supabase Auth + Supabase Storage) | Self-hosted Postgres | Confirmed preference. `auth.users` handles authentication; no custom password table or fake SQL users. | Adopted |
| DEC-004 | Single Consolidated SQL File | Create one consolidated `database_setup.sql` at project root with 30 numbered sections. | Multiple files in `supabase/migrations/` | Explicitly required by Admin Panel prompt §23. | Adopted |
| DEC-005 | Design Token Palette | Adopt `DESIGN.md` §2.1 tokens (`#080807` Midnight, `#11100E` Deep Charcoal, `#191714` Raised Charcoal, `#C9A45C` Champagne Gold, `#A77D36` Antique Gold, `#E4C987` Pale Gold, `#F4EBDD` Warm Ivory, `#C9C0B2` Muted Cream, `#928879` Muted Taupe, `#6E9B78` Success, `#D87970` Error), harmonized with `#111111` / `#1B1B1B` / `#242424` / `#C8A45D` from `PROJECT_OVERVIEW.md` §13.3 in Tailwind config. | Only `PROJECT_OVERVIEW.md` §13.3 | `DESIGN.md` §2.1 provides full semantic surface depth and WCAG AA contrast guidance. | Adopted |
| DEC-006 | Typography Pairing | `Cormorant Garamond` (display serif headings) + `DM Sans` (UI/body sans-serif) | `Playfair Display` + `Inter` | Matches `DESIGN.md` §3.1; tabular numerals enabled for prices, SKUs, and metrics. | Adopted |
| DEC-007 | Supplied Emblem Framing | Frame `ref/Bite & Bliss Gold Patisserie Emblem.png` inside a circular gold-ringed medallion container (`rounded-full overflow-hidden border`) in the admin sidebar/login header until a transparent export is supplied. | Raw rectangular `<img>` | Inspected PNG has a white outer margin around the dark circular emblem; circular framing prevents white corners on dark surfaces without altering the supplied asset. | Adopted (Reversible) |
| DEC-008 | Category Taxonomy | Support hierarchical `categories` (`parent_id` self-FK for subcategories). Initial optional seed categories are **not** auto-populated as fake catalog items; Admin creates/manages real categories. | Hardcoded categories | Prompt §31 forbids inventing products/prices; §10 supports parent/subcategory hierarchy. | Adopted |
| DEC-009 | Monetary Data Type | PostgreSQL `NUMERIC(12, 2)` across all price, MRP, discount, delivery fee, tax, and order/invoice totals. | `INTEGER` paise | Explicitly mandated by Prompt §13 & §23 (*"Use precise PostgreSQL NUMERIC types for money. Never use floating-point database types"*). | Adopted |
| DEC-010 | Inventory Model | Finished-product (and optional variant) stock tracking (`inventory_items` + append-only `inventory_movements` with reason, actor, and timestamp). Negative stock prevented by `CHECK (stock_quantity >= 0)`. | Ingredient-level recipe BOM | Prompt §12 confirms finished-product stock initially; ingredient recipes remain future extensions. | Adopted |
| DEC-011 | GST & Tax Foundation | Configurable `tax_configurations` and `tax_components` (`CGST`, `SGST`, `IGST`) with `is_gst_registered = false` default in `business_settings` and zero invented GSTIN/rates. | Hardcoded 5%/18% GST | Prompt §14 strictly forbids inventing GSTIN, assuming registration, or auto-applying tax. | Adopted |
| DEC-012 | Historical Integrity | `orders`, `order_items`, `order_status_history`, `invoices`, and `invoice_items` store immutable snapshots (`product_name_snapshot`, `sku_snapshot`, `variant_snapshot`, `seller_snapshot`, `tax_breakdown_json`). | Live FKs only | Prompt §16 & §23 require product/tax/settings changes never rewrite historical orders/invoices. | Adopted |
| DEC-013 | Non-Recursive RLS | Use `SECURITY DEFINER` helper functions (`public.current_user_has_role(...)`, `public.current_user_has_permission(...)`) with `SET search_path = public` so RLS policies never self-query `user_roles` recursively. | Inline subqueries on `user_roles` in policies | Prompt §23 explicitly warns against recursive RLS policies and requires fixed `search_path`. | Adopted |

---

## 2. Reference Comparison — Gaps, Conflicts & Missing Data

1. **Missing Dune Desserts screenshot in `ref/`:** `DESIGN.md` mentions a `736 × 1224` reference image not present in `ref/`. Non-blocking (`DESIGN.md` provides complete visual direction).
2. **Express API conflict resolved:** `PROJECT_OVERVIEW.md` §12 lists `Node.js + Express`, while Prompt #2 §2 asks to evaluate whether it is needed now. Resolved in **DEC-002** (omit Express for Admin Panel + DB phase; add only when server-side secrets/Razorpay webhooks require it).
3. **Money type conflict resolved:** Earlier Phase 1 draft proposed `INTEGER` paise; Prompt #2 §13 requires `NUMERIC(12, 2)` (**DEC-009**).
4. **Missing business master data (awaiting owner):** Legal entity name, registered address, FSSAI license, GSTIN/tax rates, serviceable PIN codes, delivery fees, delivery time slots, cut-off times, pickup address, actual product menu/prices/allergens/images, and supplier list. None are fabricated in code or SQL.
5. **Local toolchain gap:** `node`, `npm`, and `git` are not currently installed on this Windows host.
