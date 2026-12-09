# DEPLOYMENT & SUPABASE MANUAL SETUP GUIDE — Bite & Bliss

**Last updated:** 2026-12-09  
**Production Frontend URL (`VITE_APP_URL`):** `https://bitebliss-tawny.vercel.app`  
**Supabase Project:** `https://qlkpvczseggfrdujaeno.supabase.co`

---

## 1. Environment Variables Separation

- **Frontend / Vercel (`VITE_*` — public keys only; NEVER place secrets here):**
  - `VITE_SUPABASE_URL=https://qlkpvczseggfrdujaeno.supabase.co`
  - `VITE_SUPABASE_PUBLISHABLE_KEY=<supabase_publishable_or_anon_key>`
  - `VITE_APP_URL=https://bitebliss-tawny.vercel.app`
- **Supabase Edge Functions Secrets (`npx supabase secrets set` — server-only):**
  - `APP_URL=https://bitebliss-tawny.vercel.app`
  - `RAZORPAY_KEY_ID=<rzp_test_key_id>` *(TEST MODE only — `rzp_live_*` blocked)*
  - `RAZORPAY_KEY_SECRET=<razorpay_test_key_secret>`
  - `RAZORPAY_WEBHOOK_SECRET=<razorpay_test_webhook_secret>`
  - Optional Email: `RESEND_API_KEY=<resend_api_key>`, `EMAIL_FROM=<verified_sender_email>`

---

## 2. Database Migration Order (Supabase Dashboard → SQL Editor)
Execute additive SQL files in strict sequence on `qlkpvczseggfrdujaeno`:
1. `database_setup.sql` *(Already applied on live Supabase)*
2. `database_public_homepage_fix.sql` *(Already applied on live Supabase)*
3. `database_phase2_migration.sql` *(Pending — run first)*
4. `database_phase3_migration.sql` *(Pending — run second)*
5. `database_phase4_migration.sql` *(Pending — run third)*

---

## 3. Supabase Edge Functions Deployment
```bash
npx supabase login
npx supabase link --project-ref qlkpvczseggfrdujaeno
npx supabase secrets set \
  APP_URL="https://bitebliss-tawny.vercel.app" \
  RAZORPAY_KEY_ID="rzp_test_your_test_key_id" \
  RAZORPAY_KEY_SECRET="your_razorpay_test_key_secret" \
  RAZORPAY_WEBHOOK_SECRET="your_razorpay_test_webhook_secret"

npx supabase functions deploy razorpay-create-order
npx supabase functions deploy razorpay-verify-payment
npx supabase functions deploy razorpay-webhook --no-verify-jwt
npx supabase functions deploy razorpay-admin-actions
npx supabase functions deploy admin-provision-staff
```

---

## 4. Supabase Auth & Storage Checklists
1. **Authentication → URL Configuration**:
   - **Site URL:** `https://bitebliss-tawny.vercel.app`
   - **Additional Redirect URLs:**
     - `https://bitebliss-tawny.vercel.app/login`
     - `https://bitebliss-tawny.vercel.app/register`
     - `https://bitebliss-tawny.vercel.app/staff/login`
     - `https://bitebliss-tawny.vercel.app/admin/login`
     - `http://localhost:5173/login` *(local dev only)*
2. **Storage Buckets**: Confirm `product-images`, `category-images`, `brand-assets`, `banner-images` (public) and `custom-cake-uploads` (private).

---

## 5. Razorpay Dashboard & Admin Activation
1. Add **Webhook URL**: `https://qlkpvczseggfrdujaeno.supabase.co/functions/v1/razorpay-webhook` with matching `RAZORPAY_WEBHOOK_SECRET`, subscribed to `payment.captured`, `order.paid`, `payment.failed`, `refund.created`, and `refund.processed`.
2. Add **Website Allowlist**: `https://bitebliss-tawny.vercel.app` *(do not configure static server IP whitelisting for default Supabase Edge Functions, as their outbound IPs are dynamic)*.
3. Open `https://bitebliss-tawny.vercel.app/admin/settings` → verify Test Mode (`rzp_test_*`) first, confirm checkout/webhook/refund flow, then switch to Live keys.
4. Keep `Business is GST Registered` disabled (`is_gst_registered = false`) until official legal details, GSTIN, Registered State, product HSN codes, and GST rates are confirmed.
