# CUSTOMER WEBSITE IMPLEMENTATION PLAN — Bite & Bliss (Phase 2)

**Last updated:** 2026-12-04  
**Status:** Proposed Plan — Awaiting Project Owner Authorization  
**Design System:** Midnight Gold Patisserie (`ref/DESIGN.md`, `tailwind.config.js`)  
**Tech Stack:** React 18 + Vite + JavaScript + Tailwind CSS + `@supabase/supabase-js` + Supabase PostgreSQL/Auth/Storage

---

## 1. Guiding Principles & Guardrails

- **No Implementation Before Authorization:** No source code, schema, or config changes until the project owner approves Phase 2.
- **Preserve Phase 1 Admin Panel:** Keep all `/admin/*` routes, permissions, and workflows intact and regression-tested.
- **Zero Fabricated Business Data:** Never hardcode fake products, prices, PIN codes, delivery charges, GST rates, GSTIN, or fake customer reviews. Render clean, honest empty states when master data is unconfigured.
- **Zero Client-Side Pricing Trust:** All product prices, variant adjustments, customization surcharges, discounts, coupon validations, delivery charges, and GST/tax totals are recomputed server-side inside PostgreSQL `SECURITY DEFINER` RPCs at checkout.
- **Phase 2 Scope Boundaries:** No live payment gateway (Razorpay/cards), no staff/delivery operational dashboards. Checkout prepares a clean `paymentProvider` interface for Phase 3.

---

## 2. Database Migration Plan (`database_phase2_migration.sql`)

Additive, idempotent SQL migration (preserving all existing tables & data from `database_setup.sql`):

### 2.1 New Tables
1. **`public.carts`** (`id UUID PK`, `customer_id UUID UNIQUE -> customers ON DELETE CASCADE`, `updated_at`, `created_at`)
2. **`public.cart_items`** (`id UUID PK`, `cart_id UUID -> carts ON DELETE CASCADE`, `product_id UUID -> products ON DELETE CASCADE`, `variant_id UUID -> product_variants ON DELETE CASCADE`, `customization_json JSONB DEFAULT '[]'`, `quantity INTEGER > 0`, `created_at`, `updated_at`)
3. **`public.wishlists`** (`id UUID PK`, `customer_id UUID -> customers ON DELETE CASCADE`, `product_id UUID -> products ON DELETE CASCADE`, `created_at`, `UNIQUE(customer_id, product_id)`)
4. **`public.product_reviews`** (`id UUID PK`, `product_id UUID -> products ON DELETE CASCADE`, `customer_id UUID -> customers ON DELETE CASCADE`, `order_id UUID -> orders ON DELETE SET NULL`, `rating SMALLINT CHECK (1..5)`, `title TEXT`, `comment TEXT`, `is_verified_purchase BOOLEAN`, `is_approved BOOLEAN DEFAULT true`, `created_at`, `updated_at`, `UNIQUE(product_id, customer_id)`)
5. **`public.collections`** & **`public.collection_products`** (optional curated groupings such as Signature Collection, Birthday Specials, Seasonal Desserts, with `slug`, `description`, `image_url`, `display_order`, `is_active`).
6. **`public.newsletter_subscribers`** (`id UUID PK`, `email TEXT UNIQUE NOT NULL`, `consent_given BOOLEAN NOT NULL DEFAULT true`, `is_active BOOLEAN DEFAULT true`, `created_at`).

### 2.2 Safe Additive Columns (If Approved)
- `banners.placement TEXT DEFAULT 'promo'` (`announcement`, `hero`, `promo`, `occasion`) to distinguish announcement strip vs hero/promotional banners dynamically.
- `orders.guest_lookup_token TEXT` (hashed or random UUID token for secure guest order confirmation/tracking if guest checkout is enabled).

### 2.3 RLS Policy Additions (Least Privilege)
- **Public (`anon` + `authenticated`) `SELECT`:**
  - `categories` (`is_active = true`)
  - `products` (`is_active = true`)
  - `product_images` (for active products)
  - `product_variants` (`is_active = true` and parent product active)
  - `product_customization_options` (`is_active = true` and parent product active)
  - `banners` (`is_active = true` and within `start_at..end_at`)
  - `delivery_zones` (`is_active = true`)
  - `delivery_slots` (`is_active = true`)
  - `tax_configurations` & `tax_components` (`is_active = true`)
  - `collections` & `collection_products` (`is_active = true`)
  - `product_reviews` (`is_approved = true`)
  - Safe `public_store_settings` view or column-safe `SELECT` on `business_settings` (exposing store name, tagline, logo, store_status, pickup settings, social links, city/state, currency, `is_gst_registered`, contact email/phone, FSSAI — excluding internal `updated_by`).
  - Safe `public_product_availability` view (or `anon` SELECT on `inventory_items` exposing `product_id`, `variant_id`, `track_inventory`, `available_quantity > 0`, `low_stock_threshold`, `allow_backorder` without exposing supplier/admin fields).
- **Customer Self-Service (`authenticated`):**
  - `customers`: `INSERT`/`UPDATE` own row (`profile_id = auth.uid()`).
  - `customer_addresses`: `INSERT`/`UPDATE`/`DELETE` own addresses (via `customer_id -> customers.profile_id = auth.uid()`).
  - `carts`, `cart_items`, `wishlists`: full CRUD only for own `customer_id`.
  - `order_status_history`: `SELECT` for orders belonging to own `customer_id`.
  - `product_reviews`: `INSERT`/`UPDATE`/`DELETE` own review (plus verified-purchase check).
  - `storage.objects` (`custom-cake-uploads`): `INSERT` for authenticated users under `${auth.uid()}/...`.

### 2.4 Database Triggers & `SECURITY DEFINER` RPCs
1. **Update `handle_new_auth_user()`:** Automatically assign `'customer'` role in `user_roles` (when no staff role exists) and upsert a `customers` row linked to `profile_id = NEW.id`.
2. **`validate_coupon_for_cart(p_code, p_subtotal, p_customer_id)`:** Validates active status, date window, `min_order_amount`, `usage_limit`, `per_customer_limit`, and computes capped discount amount.
3. **`preview_checkout_totals(p_items, p_fulfilment_type, p_postal_code, p_coupon_code)`:** Authoritative server-side breakdown (item prices, discounts, delivery fee/free-delivery threshold, GST components when `business_settings.is_gst_registered = true`, and final total).
4. **`place_customer_order(p_payload)`:** Atomic `SECURITY DEFINER` transaction:
   - Checks `business_settings.store_status = 'open'`.
   - Locks & validates all products, variants, customization options (`extra_price`), and `inventory_items` (`FOR UPDATE`).
   - Recomputes prices, product discounts, coupon discounts (`FOR UPDATE` on `coupons`), delivery zone fee/min-order, slot cut-off & `max_orders` capacity, and tax breakdown.
   - Prevents duplicate submissions via client idempotency key or unique constraint.
   - Inserts `orders`, `order_items` (full snapshots), `order_status_history` (`placed`), deducts/reserves `inventory_items` + logs `inventory_movements`, increments `coupons.times_used`, clears customer's DB cart, and inserts an admin `notifications` alert.
5. **`get_order_tracking_by_number(p_order_number, p_lookup_token)`:** Secure guest order confirmation/tracking lookup.
6. **`request_customer_order_cancellation(p_order_id, p_reason)`:** Allows authenticated customers to cancel only when `order_status = 'placed'`.

---

## 3. Staged Frontend Execution Order

| Stage | Deliverables | Verification Gate |
|---|---|---|
| **Stage 1: Project Audit** | `.ai/CUSTOMER_WEBSITE_AUDIT.md`, `.ai/CUSTOMER_WEBSITE_PLAN.md` | Owner review & authorization |
| **Stage 2: DB Migration & Customer Core** | Apply `database_phase2_migration.sql`; extend `AuthContext.jsx`; create `CartContext.jsx`, `WishlistContext.jsx`, `StoreContext.jsx` (business settings); create `storefrontService.js`, `customerService.js`, `checkoutService.js`; update routing (`/` customer, `/admin/*` preserved, `/admin/login` for admin) | Live RLS checks (`anon` vs `customer` vs `admin`) |
| **Stage 3: Storefront Shell & Homepage** | `StorefrontLayout`, `AnnouncementBar`, `Header`, `MobileDrawer`, `Footer`, `ProductCard`, `HomePage` (Hero, Featured, Categories, Bestsellers, Promos, Benefits, Reviews) | Responsive 320px/768px/1280px check, dynamic DB loading & empty states |
| **Stage 4: Catalogue, Search & Product Detail** | `/shop`, `/category/:slug`, `/collections/:slug`, `/search` (debounced), sorting & combined filters, pagination, `/product/:slug` (gallery + zoom, variant switcher, dynamic MRP/discount/GST, custom cake options + photo upload, reviews, related products) | Variant price/stock switching, filter combinations, accessibility audit |
| **Stage 5: Cart, Wishlist, Auth & Account** | `CartDrawer`, `/cart`, `/wishlist`, `/login`, `/register`, `/account`, `/account/profile`, `/account/addresses`, `/offers`, guest-to-auth cart merge | Auth persistence, address CRUD, wishlist & cart sync |
| **Stage 6: Checkout & Order Tracking** | `/checkout` (info, address/pickup, PIN & slot validation, coupon validation, GST/order summary, Phase 3 payment interface placeholder, atomic order placement), `/account/orders`, `/account/orders/:id` (status timeline + cancellation if applicable) | End-to-end order placement, stock deduction, trusted price verification |
| **Stage 7: Testing & Security Audit** | Unit tests (pricing/discount/cart/checkout validators), RLS negative tests (cross-customer isolation, price tampering rejection, admin route block), responsive & WCAG 2.2 AA check, Phase 1 Admin regression tests | `npm test`, `npm run build`, live verification checklist |
| **Stage 8: Documentation & Handover** | Update `.ai/CUSTOMER_WEBSITE_PROGRESS.md`, `.ai/CUSTOMER_WEBSITE_IMPLEMENTATION.md`, `.ai/CUSTOMER_WEBSITE_TESTING.md`, `.ai/FILE_MAP.md`, `.ai/CURRENT_STATE.md`, Phase 3 payment integration notes | Final completion report |

---

## 4. Proposed Route Map (Separating Customer & Admin)

### Customer Routes (`StorefrontLayout`)
- `/` — Homepage
- `/shop` — Full Catalogue (with filters, sort, pagination)
- `/category/:slug` — Category / Subcategory Listing
- `/collections` & `/collections/:slug` — Curated Collections
- `/product/:slug` — Product Detail Page
- `/search` — Search Results
- `/offers` — Active Promotions & Coupons
- `/cart` — Shopping Cart
- `/wishlist` — Saved Wishlist
- `/checkout` — Checkout Workflow
- `/login` — Customer Sign In & Password Reset
- `/register` — Customer Registration
- `/account` — Customer Dashboard (ProtectedCustomerRoute)
- `/account/profile` — Profile Management
- `/account/addresses` — Saved Addresses Management
- `/account/orders` — Order History
- `/account/orders/:id` — Order Details & Tracking
- `/privacy-policy`, `/terms`, `/refund-policy`, `/delivery-info` — Storefront Info & Policies

### Preserved Admin Routes (`ProtectedAdminRoute` + `AdminLayout`)
- `/admin/login` — Admin & Manager Login (plus compatibility redirect if needed)
- `/unauthorized` — Unauthorized Access View
- `/admin/*` — All 16 existing Phase 1 Admin routes unchanged
