# CUSTOMER WEBSITE TESTING & SECURITY LOG — Bite & Bliss (Phase 2)

**Last updated:** 2026-12-04  
**Environment:** Windows, Node `v22.23.5`, npm `10.9.9`, `c:\BiteBliss`

---

## 1. Automated & Static Verification Results (Observed)

| Check ID | Scope | Command / Method | Result | Observed Details |
|---|---|---|---|---|
| **P2-CHK-001** | Unit & Component Tests (Phase 1 Regression + Phase 2) | `npm test` (`vitest run`) | **Passed (26/26)** | `orderTransitions.test.js` (3), `validators.test.js` (5), `pricing.test.js` (8), `ProtectedRoute.test.jsx` (4), `storefrontSecurity.test.jsx` (6) |
| **P2-CHK-002** | Production Bundle Compilation | `npm run build` (`vite build`) | **Passed** | 1712 modules transformed in 7.72s (`dist/index.html`, CSS `32.36 kB`, JS `776.10 kB`) |
| **P2-CHK-003** | SQL Schema <-> Frontend Sync & Secret Scan | Node static audit across 76 `.js`/`.jsx` files, `dist/assets/*.js`, `database_setup.sql`, `database_phase2_migration.sql` | **Passed** | 36 SQL tables, 21 RPCs; 0 unknown `.from()` tables; 0 unknown `.rpc()` calls; 0 `SERVICE_ROLE`/`rzp_live`/`rzp_test` hits in `src/` or `dist/`; 0 `Dune Desserts` references |

---

## 2. Security Checklist Verified

- **No Privileged Keys in Browser:** Only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` used via `src/services/supabaseClient.js`.
- **Trusted Pricing & Inventory:** `buildRpcOrderItems` strips all client price/subtotal fields; `preview_checkout_totals` and `place_customer_order` recompute product prices, variant adjustments/overrides, active product discounts, customization `extra_price`, coupon rules, delivery zone fees, and GST strictly in PostgreSQL.
- **Idempotent Order Placement:** `CheckoutPage` generates a per-attempt `idempotency_key` checked by `place_customer_order` to prevent duplicate orders on double-submit.
- **Strict Customer Isolation:** `ProtectedCustomerRoute` and PostgreSQL RLS restrict `customers`, `customer_addresses`, `carts`, `cart_items`, `wishlists`, `orders`, and `order_status_history` to the owning `auth.uid()`.
- **Guest Order Privacy:** Guest order lookup uses a random 32-hex `guest_lookup_token` verified inside `get_guest_order_receipt` RPC rather than exposing `orders` to `anon`.
- **GST Honesty:** `calculateGstDisplayBreakdown` and SQL checkout RPCs output `tax_amount = 0` and omit GST breakdowns unless `business_settings.is_gst_registered = true` and active `tax_configurations` exist.

---

## 3. Live End-to-End Verification Pending Owner Execution

1. **Execute `database_phase2_migration.sql`** in Supabase Dashboard → SQL Editor (`qlkpvczseggfrdujaeno.supabase.co`).
2. **Add Supabase Auth Redirect URLs** in Dashboard → Authentication → URL Configuration (`http://localhost:5173/login` and `http://localhost:5173/admin/login`).
3. **Populate Business Master Data (`ISS-004`):** Add real categories, products, images, variants, delivery zones/PINs, slots, and business contact details in `/admin`.
4. **Live Browser Walkthrough (320px / 768px / 1280px+):** Test homepage, catalogue filters/search, PDP variant & customization selection, cart merge on login, wishlist, address CRUD, checkout order creation, order tracking timeline, and Phase 1 `/admin/*` CRUD regression.
