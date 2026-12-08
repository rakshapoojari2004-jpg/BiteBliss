# DEPLOYMENT & SUPABASE MANUAL SETUP GUIDE — Bite & Bliss

**Last updated:** 2026-12-03  
**Status:** Development / Supabase Connected (`qlkpvczseggfrdujaeno.supabase.co`)

---

## 1. Local Prerequisites & Environment
1. Node.js `v22.23.5` installed; `npm` dependencies installed (`@supabase/supabase-js@2.120.0`).
2. `.env` configured (never committed to Git):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY` (or legacy `VITE_SUPABASE_ANON_KEY`)
   - **NEVER** put `SUPABASE_SERVICE_ROLE_KEY` in `.env` or frontend code.

## 2. Supabase Checklist
1. **SQL Setup (`database_setup.sql`):** Verified live tables & RPCs exist on `qlkpvczseggfrdujaeno.supabase.co`.
2. **First Admin User (If Not Done Yet):**
   - Go to **Authentication → Users → Add user** and create your admin email + password.
   - Run the Section 29 bootstrap SQL snippet from `database_setup.sql` in SQL Editor with your admin email to assign the `admin` role.
3. **Password Recovery Redirects (Dashboard-Only):**
   - Go to **Authentication → URL Configuration**, set Site URL (e.g., `http://localhost:5173`), and add `http://localhost:5173/login` to Redirect URLs.
4. **Storage Buckets Check:**
   - Confirm `product-images`, `category-images`, `brand-assets`, `banner-images` (public) and `custom-cake-uploads` (private) appear in **Storage**.
