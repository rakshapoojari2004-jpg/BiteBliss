# Phase 4 Security, Razorpay, GST, Invoice & Production Setup — Bite & Bliss

**Production Frontend URL (`VITE_APP_URL`):** `https://bitebliss-tawny.vercel.app`  
**Supabase Project:** `https://qlkpvczseggfrdujaeno.supabase.co`

---

## 1. SQL Migration Execution Order (Supabase Dashboard -> SQL Editor)
Execute additive migrations in order (each is idempotent and non-destructive):
1. `database_phase2_migration.sql` (cart, wishlist, reviews, collections, `preview_checkout_totals`, `place_customer_order`, `ensure_customer_profile`)
2. `database_phase3_migration.sql` (`staff_tasks`, staff assignment, COD collection columns, customizable role RPCs)
3. `database_phase4_migration.sql` (`payments`, `payment_attempts`, `payment_refunds`, `payment_webhook_events`, `invoice_number_seq`, `issue_order_invoice`, `confirm_verified_razorpay_payment`, `record_failed_razorpay_payment`, `record_razorpay_refund`, GST inclusive/exclusive & shipping tax calculation, COD & Razorpay settings)

---

## 2. Supabase Edge Functions Deployment & Server Secrets
Never place secrets inside `VITE_*` variables or `.env` frontend configs. Set server-only secrets via Supabase CLI (`supabase secrets set`):

```bash
supabase secrets set \
  APP_URL="https://bitebliss-tawny.vercel.app" \
  RAZORPAY_KEY_ID="rzp_test_your_test_key_id" \
  RAZORPAY_KEY_SECRET="your_razorpay_test_key_secret" \
  RAZORPAY_WEBHOOK_SECRET="your_razorpay_test_webhook_secret" \
  RESEND_API_KEY="optional_resend_api_key" \
  EMAIL_FROM="orders@your-domain.com"
```

Deploy Edge Functions:
```bash
supabase functions deploy razorpay-create-order
supabase functions deploy razorpay-verify-payment
supabase functions deploy razorpay-webhook --no-verify-jwt
supabase functions deploy razorpay-admin-actions
supabase functions deploy admin-provision-staff
```

> **Important:** `razorpay-webhook` MUST be deployed with `--no-verify-jwt` because Razorpay posts webhook HTTP callbacks without a Supabase user JWT, authenticated strictly via raw-body HMAC-SHA256 `x-razorpay-signature` verification inside the function.

---

## 3. Razorpay Dashboard Configuration
1. **Webhook URL:** `https://qlkpvczseggfrdujaeno.supabase.co/functions/v1/razorpay-webhook`
2. **Webhook Secret:** Match `RAZORPAY_WEBHOOK_SECRET` set in Supabase Edge Function secrets.
3. **Subscribed Events:** `payment.captured`, `order.paid`, `payment.failed`, `refund.created`, `refund.processed`.
4. **Admin Activation (TEST MODE Locked):** In `/admin/settings` -> **Razorpay & Payment Gateway Settings**, confirm `Razorpay Mode: TEST`, keep **Enable Razorpay Online Payment (TEST MODE)** active, enter your Test Key ID (`rzp_test_...`), and save. Live keys (`rzp_live_*`) remain blocked until explicitly approved.

---

## 4. Supabase Auth Production URL Configuration (Manual Dashboard Step)
Go to **Supabase Dashboard -> Authentication -> URL Configuration**:
- **Site URL:** `https://bitebliss-tawny.vercel.app`
- **Additional Redirect URLs:**
  - `https://bitebliss-tawny.vercel.app/login`
  - `https://bitebliss-tawny.vercel.app/register`
  - `https://bitebliss-tawny.vercel.app/staff/login`
  - `https://bitebliss-tawny.vercel.app/admin/login`
  - `http://localhost:5173/login` (local dev only)

---

## 5. Vercel Environment Variables
In Vercel Project Settings -> Environment Variables (Production):
- `VITE_SUPABASE_URL` = `https://qlkpvczseggfrdujaeno.supabase.co`
- `VITE_SUPABASE_PUBLISHABLE_KEY` = publishable anon key
- `VITE_APP_URL` = `https://bitebliss-tawny.vercel.app`
- `vercel.json` handles SPA client-side route rewrites (`/login`, `/account/*`, `/admin/*`, `/staff/*`, `/track-order`).

---

## 6. GST & Tax Activation Checklist (Before Production Enablement)
GST remains inactive (`is_gst_registered = false`) until the business confirms with its tax advisor:
1. Legal business name, confirmed **GSTIN**, and **Registered State**.
2. Confirmed GST rates (`0%`, `5%`, `12%`, `18%`, `28%`) and `inclusive` vs `exclusive` pricing per category/product.
3. Confirmed **HSN codes** on bakery products (`/admin/products/:id`).
4. Confirmed shipping taxability and shipping tax rule (`/admin/settings`).
