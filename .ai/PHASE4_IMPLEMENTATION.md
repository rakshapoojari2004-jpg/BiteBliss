# PHASE 4 IMPLEMENTATION — Payment Gateway, Razorpay, Webhooks, GST, Invoices & Production Config

**Last updated:** 2026-12-09  
**Production Frontend URL (`VITE_APP_URL`):** `https://bitebliss-tawny.vercel.app`  
**Supabase Project:** `https://qlkpvczseggfrdujaeno.supabase.co`  
**Backend Architecture:** Existing Supabase PostgreSQL + Supabase Edge Functions (`supabase/functions/`) — no Express server introduced.

---

## 1. Existing & Phase 4 Files Summary

### Database Migration (`database_phase4_migration.sql`)
- Extends `payment_status_type` enum (`partially_refunded`, `cancelled`).
- Additive columns on `business_settings` (`registered_state`, `delivery_enabled`, `default_delivery_charge`, `free_delivery_threshold`, `shipping_taxable`, `shipping_tax_configuration_id`, `cod_enabled`, `razorpay_enabled`, `razorpay_mode`, `razorpay_key_id`, `razorpay_methods_json`, `invoice_enabled`, `invoice_prefix`, `invoice_auto_generate_on_paid`, `invoice_terms`, `email_notifications_enabled`, `email_sender_name`, `email_sender_address`), `products` (`hsn_code`), `tax_configurations` (`pricing_mode`, `rate_percent`), `orders` (`shipping_tax_amount`, `pricing_mode_snapshot`, `seller_state_snapshot`, `buyer_state_snapshot`, `tax_supply_type`, `shipment_reference`, `tracking_url`), `order_items` (`hsn_code_snapshot`, `taxable_value`), `invoices`, and `invoice_items`.
- New tables with indexes & strict RLS: `payments` (including `confirmation_email_sent_at`), `payment_attempts`, `payment_refunds`, and `payment_webhook_events` (admin read-only; client writes disallowed).
- Concurrency-safe invoice sequence & RPC: `invoice_number_seq`, `generate_invoice_number`, and `issue_order_invoice` (with caller authorization check for user JWTs vs `service_role`, historical snapshot preservation, and customer invoice notification).
- Shared server-authoritative GST + shipping preview (`preview_checkout_totals`) and order placement (`place_customer_order` with per-item tax reset & proportional item discount tracking).
- Atomic payment/webhook RPCs restricted exclusively to `service_role` (`REVOKE ALL FROM PUBLIC, anon, authenticated`): `confirm_verified_razorpay_payment`, `record_failed_razorpay_payment`, `record_razorpay_refund`, `claim_order_confirmation_email`.

### Supabase Edge Functions
- `supabase/functions/_shared/cors.ts` — CORS allowlist & Razorpay signature headers.
- `supabase/functions/_shared/razorpay.ts` — Web Crypto timing-safe HMAC-SHA256 verification (`verifyCheckoutSignature`, `verifyWebhookSignature`), `callRazorpayApi`, `sendTransactionalOrderEmail` (Resend API, gated by `RESEND_API_KEY` and `business_settings.email_notifications_enabled`).
- `supabase/functions/razorpay-create-order/index.ts` — Authenticated checkout order creation/retry (`existing_order_id`), server price/stock RPC enforcement, Razorpay `/v1/orders` API call, `payments` + `payment_attempts` persistence.
- `supabase/functions/razorpay-verify-payment/index.ts` — Order ownership check, HMAC-SHA256 checkout signature check, `/v1/payments/{id}` verification & auto-capture for `authorized`, atomic DB confirmation, atomic email claim before sending.
- `supabase/functions/razorpay-webhook/index.ts` — Deployed with `--no-verify-jwt`; verifies raw request body HMAC-SHA256 signature (`x-razorpay-signature`), logs & deduplicates `payment_webhook_events`, handles `payment.captured`, `order.paid`, `payment.authorized`, `payment.failed`, `refund.created`, and `refund.processed`.
- `supabase/functions/razorpay-admin-actions/index.ts` — `orders.manage`-guarded invoice issuance, Razorpay order reconciliation, and full/partial refund initiation with audit logging.

### Frontend & Configuration Updates
- **Storefront & Customer:** `CheckoutPage.jsx` (Razorpay Standard Checkout TEST MODE + optional COD, old `DummyPaymentModal` removed), `OrderConfirmationPage.jsx`, `AccountOrderDetailPage.jsx`, `TrackOrderPage.jsx`, `paymentService.js` (`rzp_live_*` guard + `DEMO-` ledger exclusion), `invoiceService.js`, `checkoutService.js` (client-paid & demo payment bypasses removed), `appUrl.js`, `authService.js`, `pricing.js`, `orderTransitions.js`, plus five compliance/support pages (`PrivacyPolicyPage.jsx`, `TermsAndConditionsPage.jsx`, `RefundPolicyPage.jsx`, `ShippingDeliveryPolicyPage.jsx`, `ContactUsPage.jsx`, `PolicyPageShell.jsx`, `Footer.jsx`).
- **Admin Atelier:** `PaymentsPage.jsx` (`/admin/payments`, preserving genuine historical records while excluding `DEMO-` entries), `OrderDetailPage.jsx` (Invoice generate/print + Shipment Reference & Tracking URL editor), `SettingsPage.jsx` (Locked `Razorpay Mode: TEST` indicator, Business/Legal/COD/Shipping/Invoice/Email controls), `TaxSettingsPage.jsx` (0/5/12/18/28% GST presets & pricing mode), `ProductFormPage.jsx` (`hsn_code`), `AdminLayout.jsx`.
- Hosting & Env: `vercel.json`, `.env.example`, `.ai/PHASE4_DEPLOYMENT_AND_SECURITY.md`.

---

## 2. Database Migration Execution Order (Pending Owner Run)
Live check confirms Phase 1 (`business_settings`, `orders`) exists on `qlkpvczseggfrdujaeno.supabase.co`, while Phases 2, 3, and 4 have not yet been executed:
1. `database_phase2_migration.sql` (prerequisite helpers: `compute_effective_product_price`, `validate_coupon_for_cart`, `ensure_customer_profile`, `carts`)
2. `database_phase3_migration.sql` (`staff_tasks`, staff roles & COD permissions)
3. `database_phase4_migration.sql` (payment ledger, webhooks, GST pricing modes, immutable invoices, `service_role` RPC locks)

---

## 3. Environment Variables & Secrets Checklist
- **Vercel / Frontend (`VITE_*` — public only):** `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_APP_URL=https://bitebliss-tawny.vercel.app`.
- **Supabase Edge Function Secrets (`npx supabase secrets set` — never in `VITE_*`):**
  - `APP_URL=https://bitebliss-tawny.vercel.app`
  - `RAZORPAY_KEY_ID` (`rzp_test_...` TEST MODE only; `rzp_live_*` blocked)
  - `RAZORPAY_KEY_SECRET`
  - `RAZORPAY_WEBHOOK_SECRET`
  - Optional Email: `RESEND_API_KEY`, `EMAIL_FROM`

---

## 4. External Dashboard Steps Required
1. **Supabase SQL Editor**: Execute Phase 2 → Phase 3 → Phase 4 SQL migrations in order.
2. **Supabase Edge Functions**: Set secrets above and deploy all 5 functions (`razorpay-webhook` with `--no-verify-jwt`).
3. **Supabase Auth → URL Configuration**: Set Site URL to `https://bitebliss-tawny.vercel.app` and add `/login`, `/register`, `/staff/login`, `/admin/login` (+ `http://localhost:5173/login` for dev).
4. **Razorpay Dashboard**:
   - Register Webhook URL: `https://qlkpvczseggfrdujaeno.supabase.co/functions/v1/razorpay-webhook`
   - Events: `payment.captured`, `order.paid`, `payment.failed`, `refund.created`, `refund.processed`
   - Website Allowlist: `https://bitebliss-tawny.vercel.app` (leave server IP whitelist empty unless using a dedicated static egress proxy, since Supabase Edge Functions use dynamic egress IPs).
5. **Admin Business & GST Confirmation**: Keep `is_gst_registered = false` until legal name, GSTIN, Registered State, product HSN codes, and GST rates (`0/5/12/18/28%`) + shipping taxability are confirmed; configure delivery zones, slots, and pickup schedule in `/admin/delivery` and `/admin/settings`.
