# CUSTOMER WEBSITE AUDIT — Bite & Bliss (Phase 2 Pre-Implementation)

**Last updated:** 2026-12-04  
**Phase:** Phase 2 – Customer Website (Pre-Authorization Audit)  
**Target Supabase Project:** `qlkpvczseggfrdujaeno.supabase.co`  
**Audit Scope:** Full repository, `ref/`, `.ai/`, `database_setup.sql`, `src/`, and live Supabase anonymous read verification.

---

## 1. Environment & Phase 1 Baseline Verification

| Check | Observed Result | Source / Evidence |
|---|---|---|
| Workspace Path | `c:\BiteBliss` (no `&` character; earlier `ISS-002` path issue no longer present) | Directory inspection |
| Node.js / npm | Node `v22.23.5`, npm `10.9.9` | `node -v; npm -v` |
| Environment Config | `.env` exists at project root; `.env.example` uses `VITE_SUPABASE_URL` & `VITE_SUPABASE_PUBLISHABLE_KEY` | `Test-Path .env`, `.env.example` |
| Frontend Stack | React `18.3.1`, Vite `^4.3.4`, React Router DOM `7.1.5`, Tailwind CSS `3.4.17`, Lucide React `0.475.0`, `@supabase/supabase-js` (`^2.49.1` manifest) | `package.json` |
| Language | **JavaScript (`.js` / `.jsx`)** — no `tsconfig.json`; `tailwind.config.js` scans `./src/**/*.{js,jsx}` | `tailwind.config.js`, `src/` |
| Backend Layer (`DEC-002`) | **No Express server exists.** Direct SPA -> Supabase (`Auth`, `PostgREST`, `RPC`, `Storage`) | `.ai/ARCHITECTURE.md`, `src/services/` |
| Phase 1 Unit Tests | `npm test` **PASSED** (3 test files, 12 tests: `validators.test.js`, `orderTransitions.test.js`, `ProtectedRoute.test.jsx`) | `npm test` (2026-12-04) |
| Live Supabase `anon` Check | Anonymous `SELECT` on `business_settings`, `categories`, `products`, `product_images`, `product_variants`, `banners`, `delivery_zones`, `delivery_slots`, `coupons`, `tax_configurations` all returned `count: 0`, `err: null` | Live query via `@supabase/supabase-js` (2026-12-04) |

---

## 2. Executive Summary of Audit Findings

1. **Phase 1 Admin Panel & Schema Are Solid:** All 29 PostgreSQL tables in `database_setup.sql` have RLS enabled, use `NUMERIC(12, 2)` for currency, enforce non-recursive `SECURITY DEFINER` permission helpers, and maintain historical order/invoice snapshots. All 15 Phase 1 admin modules exist in `src/pages/` and Phase 1 unit tests pass.
2. **Public / Storefront Reads Are Currently Blocked by RLS:** Every `SELECT` policy in `database_setup.sql` Section 27 is scoped `TO authenticated`. Furthermore, `business_settings`, `banners`, `delivery_zones`, `delivery_slots`, `tax_configurations`, `tax_components`, `inventory_items`, and `coupons` require Admin/Manager permissions (e.g., `settings.view`, `banners.view`, `delivery.view`), blocking both anonymous visitors (`anon`) and logged-in `customer` users.
3. **Customer Self-Service Writes & Trusted Checkout RPCs Do Not Exist Yet:**
   - `handle_new_auth_user()` creates a `profiles` row, but does **not** assign the `'customer'` role in `user_roles` or create a linked `customers` record.
   - Customers have no RLS `INSERT`/`UPDATE`/`DELETE` policies on `customers` or `customer_addresses`.
   - Customers cannot read `order_status_history` for their own orders (only `orders.view` permission can).
   - No `INSERT` policy exists for `custom-cake-uploads` storage objects.
   - No server-side/RPC functions exist for trusted coupon validation, GST/tax calculation, slot capacity verification, or atomic customer order placement (`place_customer_order`).
4. **Several Phase 2 Database Tables Do Not Exist Yet:**
   - Persistent **Cart** (`carts`, `cart_items`)
   - **Wishlist** (`wishlists`)
   - **Product Reviews & Ratings** (`product_reviews`)
   - **Curated Collections** (`collections`, `collection_products`) — if collections beyond `is_featured`/`is_bestseller` and `categories` are needed
   - **Newsletter Subscribers** (`newsletter_subscribers`) — if newsletter signup in `DESIGN.md` §5.11 is included
5. **Route & Auth Collision to Handle Carefully:** Currently `/login` renders the Admin `LoginPage` (`src/App.jsx`), `ProtectedAdminRoute` redirects unauthenticated users to `/login`, and `AdminLayout` navigates to `/login` on sign-out. Introducing customer `/login` requires preserving a dedicated Admin login path (e.g., `/admin/login`) or role-aware routing without breaking Phase 1 admin access.
6. **Business Master Data Is Unpopulated (`ISS-004`):** Products, categories, images, variants, delivery PIN codes/fees/slots, pickup address, contact/social/FSSAI details, and GST registration status await owner input.

---

## 3. Detailed Asset & Feature Classification

### 3.1 Already Completed (Reusable from Phase 1)
- **Design Tokens & Styling:** `tailwind.config.js` (`midnight` `#080807`, `charcoal` `#11100E`, `raised` `#191714`, `surface` `#24211D`, `gold` `#C9A45C`, `gold-light` `#E4C987`, `gold-antique` `#A77D36`, `gold-border` `#3A342A`, `ivory` `#F4EBDD`, `cream` `#C9C0B2`, `taupe` `#928879`, `success` `#6E9B78`, `danger` `#D87970`), `Cormorant Garamond` + `DM Sans` fonts (`index.html`), reduced-motion & focus-visible rules (`src/styles/index.css`).
- **Brand Emblem:** `src/assets/emblem.png` (framed circularly per `DEC-007` due to white outer margin).
- **Core UI Components:** `src/components/common/UI.jsx` (`Button`, `StatusBadge`, `Card`, `LoadingState`, `EmptyState`, `ErrorBanner`, `Modal`, `ConfirmDialog`), `src/components/forms/FormControls.jsx` (`FormField`, `Input`, `Select`, `Textarea`, `Toggle`), `src/context/ToastContext.jsx`, `src/hooks/useConfirm.js`.
- **Utilities:** `src/utils/formatters.js` (`formatCurrency`, `formatDate`, `formatDateTime`, `slugify`, `getErrorMessage`), `src/utils/validators.js` (`validateImageFile`, `ALLOWED_IMAGE_MIME_TYPES`), `src/utils/orderTransitions.js` (`ORDER_STATUS_META`).
- **Supabase & Storage Client:** `src/services/supabaseClient.js` (`supabase`, `isSupabaseConfigured`, `requireSupabase`), `src/services/storageService.js` (`uploadBucketImage`, `deleteBucketImage`).
- **Admin Panel (`src/pages/*`):** All 15 admin modules, `AdminLayout.jsx`, and `ProtectedAdminRoute` remain intact.

### 3.2 Partially Completed (Schema/UI Exists, Needs Phase 2 Completion)
| Area | What Exists | What Is Missing |
|---|---|---|
| **Authentication & Profiles** | `profiles`, `roles` (`customer` role seeded), `user_roles`, `get_my_access_profile()` RPC, `AuthContext.jsx` | Customer registration (`signUp`), auto-assign `'customer'` role & create `customers` row on signup, `AuthContext` customer state, customer password reset redirect handling |
| **Categories & Subcategories** | `categories` table (`parent_id`, `slug`, `image_url`, `display_order`, `is_active`) + Admin CRUD | `anon` SELECT policy (`is_active = true`), public category service queries, `/category/:slug` & navigation integration |
| **Products, Images, Variants & Customizations** | `products`, `product_images`, `product_variants`, `product_customization_options` + Admin CRUD | `anon` SELECT policies on active products/images/variants/options, `custom-cake-uploads` customer upload policy, storefront PDP & catalogue queries, price/discount calculation helper |
| **Inventory & Stock** | `inventory_items` (`available_quantity`, `track_inventory`, `allow_backorder`), `inventory_movements`, `admin_adjust_inventory` RPC | Public availability read access (safe view or `anon`/`customer` SELECT on active products' stock status), atomic stock reservation/deduction inside `place_customer_order` RPC |
| **Pricing, Discounts & GST** | `products` discount fields (`discount_type`, `discount_value`, `discount_start_at`, `discount_end_at`, `discount_active`), `tax_configurations`, `tax_components`, `business_settings.is_gst_registered` | Public read policy for active `tax_configurations` + `tax_components`, public read of `business_settings.is_gst_registered`, server-side pricing + GST calculation in checkout RPC |
| **Coupons & Promotions** | `coupons` table (`code`, `discount_type`, `discount_value`, `min_order_amount`, `max_discount_amount`, `valid_from`, `valid_until`, `usage_limit`, `per_customer_limit`, `times_used`, `is_stackable`, `is_active`) + Admin CRUD | Public/customer coupon validation RPC (`validate_coupon`), `/offers` public read policy (active coupons/banners), optional product/category coupon scoping if needed |
| **Customers & Addresses** | `customers`, `customer_addresses` tables + customer `SELECT` RLS + Admin view | Customer `INSERT`/`UPDATE` RLS on own `customers` row; customer `INSERT`/`UPDATE`/`DELETE` RLS on own `customer_addresses` + single-default-address trigger/helper |
| **Delivery & Pickup** | `delivery_zones`, `delivery_slots`, `business_settings.pickup_*` + Admin CRUD | Public read policies (or RPC) for active zones, slots, and pickup info; slot capacity (`max_orders`) + `cutoff_hours_before` + PIN code serviceability validation |
| **Orders & Tracking** | `orders`, `order_items`, `order_status_history`, `invoices`, `invoice_items` + customer `SELECT` on `orders`/`order_items`/`invoices` | Customer `SELECT` policy on `order_status_history` for own orders; transactional `place_customer_order` RPC; optional `request_order_cancellation` RPC; guest order lookup RPC (if guest checkout enabled) |
| **Banners & Brand Settings** | `banners`, `business_settings` tables + Admin CRUD | Public `SELECT` policy for `business_settings` (non-sensitive fields / public store info) and active scheduled `banners`; optional `placement` column on `banners` (`announcement`, `hero`, `promo`, `occasion`) |

### 3.3 Completely Missing (Requires New DB Tables, RLS/RPCs, and Frontend)
1. **Customer Storefront Pages & Navigation:** Header, mobile drawer, announcement bar, footer, `/`, `/shop`, `/category/:slug`, `/collections/:slug` (or `/collections`), `/product/:slug`, `/search`, `/cart`, `/wishlist`, `/login`, `/register`, `/account/*`, `/checkout`, `/offers`, policy pages (`/privacy-policy`, `/terms`, `/refund-policy`, `/delivery-info`).
2. **Shopping Cart (`carts`, `cart_items`):** Database tables + RLS for authenticated customer cart persistence, guest `localStorage` cart, and safe post-login cart merge.
3. **Wishlist (`wishlists`):** Database table + RLS for authenticated customers (`UNIQUE(customer_id, product_id)`), plus UI controls on product cards, PDP, and `/wishlist`.
4. **Product Reviews & Ratings (`product_reviews`):** Database table (`product_id`, `customer_id`, `order_id`, `rating 1..5`, `title`, `body`, `is_verified_purchase`, `is_approved`, `created_at`), RLS (public reads approved reviews; customers insert own reviews), and UI on PDP & Homepage testimonials.
5. **Collections (`collections`, `collection_products`):** Needed if the store manages curated collections (Signature Collection, Birthday Specials, Chocolate Collection, Seasonal Desserts) beyond `is_featured` / `is_bestseller` flags.
6. **Newsletter Subscribers (`newsletter_subscribers`):** Needed if homepage includes a functional newsletter signup (`DESIGN.md` §5.11).

---

## 4. Functionality Matrix

| Feature Area | Phase 1 Status | Reused Assets | Modification Needed | New DB Support Needed | Dependencies |
|---|---|---|---|---|---|
| **Routing & Auth Separation** | Admin-only (`/login`, `/admin/*`) | `AuthContext.jsx`, `ProtectedRoute.jsx` | Move/alias admin login to `/admin/login`; customer `/login`, `/register`, `/account/*`; extend `AuthContext` | Trigger update to assign `'customer'` role & create `customers` row on signup | Auth config in Supabase Dashboard (Redirect URLs) |
| **Global Navigation & Shell** | `AdminLayout.jsx` only | `emblem.png`, `UI.jsx`, `tailwind.config.js` | New `StorefrontLayout`, `Header`, `MobileDrawer`, `AnnouncementBar`, `Footer` | Public read RLS on `business_settings`, `categories`, active `banners` | Cart count state, Auth state |
| **Homepage** | None | `formatCurrency`, `UI.jsx` | Build Hero, Featured, Categories, Bestsellers, Promos, Benefits, Reviews, Footer | Public RLS on `products`, `categories`, `banners`, `product_reviews` | Admin-entered real catalog & banners |
| **Product Catalogue & Search** | Admin `ProductsPage` only | `catalogService.js` patterns | New `storefrontService.js`, debounced search, multi-filter, sort, pagination | `anon` RLS on `products`, `categories`, `product_images`, `product_variants`, availability view/policy | Optional `collections` tables |
| **Product Detail Page (PDP)** | Admin `ProductFormPage` only | `formatCurrency`, `validators.js` | Gallery + zoom, variant switcher, dynamic price/MRP/discount, custom cake form, photo upload, reviews | `custom-cake-uploads` INSERT policy; `product_reviews` table; public inventory availability | Storage bucket RLS, `product_customization_options` |
| **Pricing, Discounts & GST** | Admin fields & `TaxSettingsPage` | `formatCurrency` | Client display helper + server-authoritative calculation | Public read of active `tax_configurations` + `tax_components`; server-side calculation in RPC | Owner GST confirmation (`is_gst_registered`) |
| **Shopping Cart** | None | `ToastContext`, `formatCurrency` | `CartContext` (guest `localStorage` + auth DB sync + login merge), `CartDrawer`, `/cart` | `carts` & `cart_items` tables + RLS + revalidation | Product/variant availability & pricing |
| **Wishlist** | None | `ToastContext` | `WishlistContext` + `/wishlist` page + card/PDP toggle | `wishlists` table + RLS | Customer auth (or guest local + auth sync) |
| **Customer Account & Addresses** | Admin `CustomersPage` view only | `FormControls.jsx`, `UI.jsx` | `/account`, `/account/profile`, `/account/addresses`, `/account/orders`, `/account/orders/:id` | Customer `INSERT`/`UPDATE` on `customers`, full own-CRUD on `customer_addresses`, `SELECT` on `order_status_history` | `AuthContext` |
| **Checkout & Order Placement** | Admin `OrdersPage` only | `orderTransitions.js`, `formatCurrency` | Multi-step `/checkout` UI (Phase 3 payment interface stubbed, no live gateway) | `place_customer_order` & `validate_coupon` `SECURITY DEFINER` RPCs; public read on `delivery_zones`/`delivery_slots` | Delivery zones, slots, pickup config |
| **Order History & Tracking** | Admin `OrderDetailPage` only | `ORDER_STATUS_META`, `StatusBadge` | Customer order list, detail snapshot view, visual status timeline | `order_status_history` customer `SELECT` policy; optional `cancel_customer_order` RPC & guest lookup RPC | `place_customer_order` |
| **Coupons & Promotions** | Admin `CouponsPage` only | `formatCurrency`, `formatDate` | `/offers` page + checkout coupon input + breakdown | `validate_coupon` RPC; public read on active promotional coupons (or safe RPC/view); optional scope columns | `coupons` table |
| **Ratings & Reviews** | None | `UI.jsx`, `Modal` | Star ratings, review list, verified-purchase badge, submission form | `product_reviews` table + RLS + moderation support | `orders` / `order_items` for verified purchase |

---

## 5. Identified Dependencies & Architecture Decisions Needed

### 5.1 Database Migration Strategy (Non-Destructive)
- `database_setup.sql` has already been executed on `qlkpvczseggfrdujaeno.supabase.co`.
- **Policy:** Never drop or reset existing tables. All Phase 2 schema additions (new tables, new columns, new RLS policies, new `SECURITY DEFINER` RPCs) must be placed in an additive, idempotent migration script (e.g., `database_phase2_migration.sql`) and executed by the owner in Supabase SQL Editor, while keeping `database_setup.sql` documentation updated.

### 5.2 Backend Architecture for Trusted Pricing, Coupons & Checkout
- Consistent with `DEC-002`, Phase 2 can avoid adding an unnecessary Express server by implementing all privileged transactional operations (coupon validation, checkout pricing/tax calculation, stock locking/reservation, atomic order + order_items + status history creation) inside PostgreSQL `SECURITY DEFINER` RPCs with `SET search_path = public`.
- Razorpay order creation and webhook verification remain deferred to Phase 3 (where Express or Supabase Edge Functions will hold `RAZORPAY_KEY_SECRET`). Phase 2 checkout will provide a clean `payment_method` abstraction (`cod` active when confirmed, plus clean Phase 3 online payment interface placeholder without collecting card details or faking paid status).

### 5.3 Minor Existing Code Observations (Do Not Alter Admin Behavior)
- `src/App.jsx` currently maps `/login` to Admin `LoginPage` and `*` to `<Navigate to="/admin" />`. This must be carefully refactored so `/admin/login` serves Admin login (or `/login` routes admins to `/admin` and customers to `/account` / `/`), and `ProtectedAdminRoute` + `AdminLayout` + `authService.requestPasswordReset` point to the correct login path.
- `index.html` hardcodes `<title>Bite & Bliss — Admin Atelier</title>`; should default to storefront branding and update per route.
- `src/pages/products/ProductFormPage.jsx` works cleanly; admin pages will not be modified unless strictly required for Phase 2 compatibility (e.g., review moderation if requested, or keeping admin untouched per §24 "Do not modify the staff panel").

### 5.4 Unconfirmed Business Decisions / Owner Inputs Required
1. **Guest Checkout vs Account-Required Checkout:** `PROJECT_OVERVIEW.md` mentions guest checkout, while Supabase RLS protects `orders` by `customer_id`. Confirm whether guest checkout should be enabled in Phase 2 (implemented via `place_customer_order` allowing `customer_id = NULL` + secure order-number & token/phone confirmation view).
2. **Customer Order Cancellation:** Confirm if customers can cancel an order while in `placed` status (before `confirmed` / `preparing`).
3. **Review Moderation:** Confirm whether reviews require admin approval (`is_approved = false` default) or auto-publish for verified purchasers (`completed` orders).
4. **Collections Structure:** Confirm whether collections (`Signature Collection`, `Birthday Specials`, etc.) should use a new `collections` table or map to `categories`/`subcategories` + `is_featured`/`is_bestseller`.
5. **Business Master Data (`ISS-004`):** Live storefront display requires real categories, products, images, delivery zones/PINs, slots, and contact details entered via the Admin Panel. Storefront will render honest empty states where data is unconfigured.
