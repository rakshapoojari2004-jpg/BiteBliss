# PROJECT CONTEXT — Bite & Bliss

**Document status:** Admin Panel & Database Phase  
**Last updated:** 2026-12-03

---

## 1. Business Overview
- **Brand Name:** Bite & Bliss
- **Tagline (from supplied emblem):** *Sweet Moments, Made Special*
- **Subtitle (from supplied emblem):** *CAKES • PASTRIES • DESSERTS*
- **Business Type:** Single-brand luxury bakery e-commerce store in India (owns its products and inventory; not a multi-vendor marketplace).
- **Initial Market:** Local delivery area in India, currency INR (`₹`).
- **Design Direction:** *Midnight Gold Patisserie* (dark charcoal/midnight surfaces, champagne gold accents, warm ivory text, Cormorant Garamond serif + DM Sans UI typography).

## 2. Current Phase Scope: Admin Panel & Database Development
**Included:**
- Consolidated PostgreSQL setup script (`database_setup.sql`) for Supabase with 30 numbered sections, RLS policies, permissions, snapshot tables, and storage buckets.
- Supabase Auth login, password recovery, session persistence, and role/permission guards (`Admin` and `Manager` active; `Bakery Staff`, `Order Handler`, `Delivery Staff`, `Customer` prepared in DB).
- Complete Admin Panel (`React + Vite + JavaScript + Tailwind CSS`):
  - Dashboard (real DB metrics + honest empty states)
  - Brand & Business Settings
  - Categories & Subcategories
  - Suppliers (ingredient/packaging/decoration vendors)
  - Products, Multiple Images, Variants & Customizations
  - Pricing, MRP, Discounts & Configurable GST/Tax Foundation
  - Inventory & Auditable Stock Movement History
  - Coupons & Promotions
  - Orders & Order Status History
  - Customers & Saved Addresses
  - Staff & Role/Permission Management
  - Promotional Banners
  - Delivery Zones & Slots
  - Notifications & Immutable Audit Logs

**Explicitly Excluded from This Phase:**
- Customer-facing storefront pages, cart, and checkout UI.
- Staff operational panel/workflows.
- Razorpay or payment gateway integration / live payment processing.
- Production deployment.

## 3. Unconfirmed Business Information (Never Invented)
- Final product catalogue, prices, ingredients, allergens, prep times.
- Supplier directory details.
- Delivery PIN codes, charges, slots, cut-off times, pickup address.
- Legal entity name, FSSAI number, GST registration status, GSTIN, and tax rates.
- Support contact phone/email and social URLs.
