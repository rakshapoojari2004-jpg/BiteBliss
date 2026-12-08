# CUSTOMER WEBSITE IMPLEMENTATION — Bite & Bliss (Phase 2)

**Last updated:** 2026-12-04  
**Design System:** Midnight Gold Patisserie (`tailwind.config.js`, `ref/DESIGN.md`)  
**Scope:** Customer Website & Storefront Integration (Payment Gateway & Staff Panel Excluded)

---

## 1. Files Created & Modified

### SQL Migration
- `database_phase2_migration.sql` — Idempotent, non-destructive additive migration adding:
  - Columns: `banners.placement`, `coupons.is_public_offer`, `coupons.applicable_category_ids`, `coupons.applicable_product_ids`, `orders.guest_lookup_token`, `orders.idempotency_key`
  - Tables (7): `collections`, `collection_products`, `carts`, `cart_items`, `wishlists`, `product_reviews`, `newsletter_subscribers`
  - Triggers: `ensure_single_default_address`, updated `handle_new_auth_user()` (auto-assigns `'customer'` role & creates `customers` row)
  - `SECURITY DEFINER` RPCs: `ensure_customer_profile()`, `compute_effective_product_price(...)`, `validate_coupon_for_cart(...)`, `preview_checkout_totals(...)`, `place_customer_order(...)`, `get_guest_order_receipt(...)`, `request_customer_order_cancellation(...)`, `submit_product_review(...)`
  - RLS policies: Public `anon` + `authenticated` `SELECT` for active storefront catalog/config/zones/slots/taxes/banners/offers; customer self-service CRUD on `customers`, `customer_addresses`, `carts`, `cart_items`, `wishlists`, `product_reviews`; customer `SELECT` on `order_status_history`; `custom-cake-uploads` customer folder `INSERT`/`DELETE`.

### Utilities & Services
- `src/utils/pricing.js` — Variant/product pricing, active discount window checks, availability resolution, rating summary, and configurable GST display calculation.
- `src/services/authService.js` — Extended with `signUpWithEmail`, `updateUserPassword`, `ensureCustomerProfileRpc`, and configurable `requestPasswordReset` redirect.
- `src/services/storefrontService.js` — Public queries for `business_settings`, `categories`, `collections`, `banners`, `products`, `product_reviews`, `delivery_zones`/`delivery_slots`, `coupons`, `newsletter_subscribers`, and `submit_product_review`.
- `src/services/customerService.js` — Customer profile, saved addresses CRUD, DB cart CRUD, wishlist CRUD, customer order history/detail, cancellation RPC, and guest order tracking RPC.
- `src/services/checkoutService.js` — Server-side `validateCouponForCart`, `previewCheckoutTotals`, `placeCustomerOrder`, `buildRpcOrderItems` (strips client prices), and private `custom-cake-uploads` photo upload.

### Contexts & Routing
- `src/context/AuthContext.jsx` — Extended with `customerProfile`, `isCustomer`, `signUp`, `updatePassword` while preserving all Phase 1 Admin RBAC exports.
- `src/context/StoreContext.jsx` — Loads store settings and active category tree globally.
- `src/context/CartContext.jsx` — Dual-mode cart (`localStorage` for guests, Supabase `carts`/`cart_items` for authenticated customers, safe merge upon login).
- `src/context/WishlistContext.jsx` — Dual-mode wishlist (`localStorage` for guests, Supabase `wishlists` for authenticated customers, automatic sync on login).
- `src/routes/ProtectedRoute.jsx` — Preserved `ProtectedAdminRoute` and added `ProtectedCustomerRoute`.
- `src/App.jsx` — Added all customer storefront and `/account/*` routes while preserving all 16 `/admin/*` routes + `/admin/login`.
- `src/components/layout/AdminLayout.jsx` — Updated Admin sign-out redirect to `/admin/login`.
- `src/pages/auth/UnauthorizedPage.jsx` — Added storefront return link alongside admin/sign-out actions.
- `index.html` — Updated default page title to `"Bite & Bliss — Luxury Patisserie"`.

### Storefront Components & Pages
- `src/components/storefront/AnnouncementBar.jsx`
- `src/components/storefront/StorefrontLayout.jsx` (Header, Categories dropdown, debounced search bar & suggestions, mobile drawer)
- `src/components/storefront/CartDrawer.jsx`
- `src/components/storefront/Footer.jsx` (Dynamic categories, business contact/FSSAI/GSTIN disclosures, newsletter signup)
- `src/components/storefront/ProductCard.jsx`
- `src/pages/storefront/HomePage.jsx`
- `src/pages/storefront/CatalogPage.jsx` (`/shop`, `/category/:slug`, `/collections/:slug`, `/search`)
- `src/pages/storefront/CollectionsPage.jsx` (`/collections`)
- `src/pages/storefront/ProductDetailPage.jsx` (`/product/:slug`)
- `src/pages/storefront/OffersPage.jsx` (`/offers`)
- `src/pages/storefront/CartPage.jsx` (`/cart`)
- `src/pages/storefront/WishlistPage.jsx` (`/wishlist`)
- `src/pages/storefront/CustomerAuthPage.jsx` (`/login`, `/register`)
- `src/pages/storefront/CheckoutPage.jsx` (`/checkout`)
- `src/pages/storefront/OrderConfirmationPage.jsx` (`/order-confirmation`)
- `src/pages/storefront/TrackOrderPage.jsx` (`/track-order`)
- `src/pages/storefront/InfoPolicyPage.jsx` (`/delivery-info`, `/privacy-policy`, `/terms`, `/refund-policy`)
- `src/pages/account/AccountLayout.jsx`, `AccountDashboardPage.jsx`, `AccountProfilePage.jsx`, `AccountAddressesPage.jsx`, `AccountOrdersPage.jsx`, `AccountOrderDetailPage.jsx`

---

## 2. Phase 3 Payment Integration Notes (Prepared Interface)

1. `CheckoutPage.jsx` isolates `paymentMethod` (`cod` active; `razorpay` explicitly marked Phase 3 and disabled without collecting card numbers or faking payment success).
2. `place_customer_order` PostgreSQL RPC rejects `'razorpay'` in Phase 2 until Phase 3 adds a trusted Node.js/Express or Supabase Edge Function endpoint holding `RAZORPAY_KEY_SECRET` to:
   - Create a Razorpay Order from the server-computed `orders.total_amount`,
   - Verify HMAC-SHA256 payment signatures server-side,
   - Transition `orders.payment_status` (`pending` → `paid`) and `orders.order_status` (`payment_pending` → `placed`/`confirmed`) atomically.
3. No payment gateway SDKs or private secrets exist in the frontend bundle.
