# BUGS, GAPS & ISSUES — Bite & Bliss

**Last updated:** 2026-12-09

---

| ID | Category | Description | Impact / Expected vs Actual | Severity | Status |
|---|---|---|---|---|---|
| ISS-001 | Environment Toolchain | Node.js & npm operational (`vitest run` and `vite build` run cleanly); Supabase CLI not installed globally (can run via `npx supabase`). | Local dev, test, and build work cleanly. | Low | Resolved |
| ISS-002 | Live Migrations Pending | Verified live against `qlkpvczseggfrdujaeno.supabase.co`: `carts`, `staff_tasks`, `payments`, and `payment_webhook_events` return HTTP `404`; `business_settings` lacks Phase 4 columns. | Checkout stays in Demo Payment Mode and `/admin/payments` shows read-only `orders` fallback until owner executes Phase 2 → Phase 3 → Phase 4 SQL in Supabase SQL Editor. | High | Open (Owner SQL Run Needed) |
| ISS-003 | Edge Functions Undeployed | Verified live via `OPTIONS`: `razorpay-create-order`, `razorpay-verify-payment`, `razorpay-webhook`, `razorpay-admin-actions`, and `admin-provision-staff` return HTTP `404`. | Live Razorpay orders, webhook capture, reconcile, refunds, and staff provisioning await `npx supabase secrets set` and `npx supabase functions deploy`. | High | Open (Owner CLI Deploy Needed) |
| ISS-004 | Missing Business & GST Data | Legal business name, GST registration confirmation / GSTIN, FSSAI licence, product HSN codes, confirmed GST rates, delivery PIN codes/fees/slots, and transactional email credentials (`RESEND_API_KEY`) remain unconfirmed. | `is_gst_registered` stays `false` (`order_receipt` issued instead of `tax_invoice`); email dispatch stays safely skipped; policy pages show clear placeholders where unconfigured. | Medium | Open (Owner Confirmation Needed) |
| ISS-005 | Dynamic Backend Outbound IP | Supabase Edge Functions run on distributed serverless infrastructure with dynamic rotating outbound IPs. | Standard Razorpay PG (`Orders`/`Payments`/`Refunds`) works without IP allowlisting; mandatory static IP allowlisting (e.g. RazorpayX) would require a static egress proxy or VPS. | Medium | Documented |
| ISS-006 | RPC Security & GST Loop Fix | Initial `database_phase4_migration.sql` lacked `REVOKE ALL` on `SECURITY DEFINER` payment RPCs and retained `v_tax_cfg` across loop iterations in `place_customer_order`. | Patched on `2026-12-09`: locked payment RPCs to `service_role`, enforced `issue_order_invoice` permissions, reset `v_tax_cfg` per item, and added atomic email deduplication. | High | Resolved in Code |
| ISS-007 | Reference Asset Gap | Dune Desserts screenshot referenced in `ref/DESIGN.md` not in `ref/`; emblem PNG white margin mitigated via circular gold border framing. | Non-blocking visual workaround in place. | Low | Mitigated in UI |
