-- ============================================================================
-- Bite & Bliss — Phase 2 Customer Storefront Additive Migration
-- File         : database_phase2_migration.sql
-- Target       : Supabase PostgreSQL 15+ (extends Phase 1 database_setup.sql)
-- Purpose      : Non-destructive, idempotent schema additions, public/customer
--                RLS policies, customer auto-provisioning, and trusted
--                SECURITY DEFINER RPCs for coupon validation, tax/checkout
--                calculation, atomic order placement, cancellation & reviews.
--
-- EXECUTION NOTES:
-- 1. Run this script ONCE in Supabase Dashboard -> SQL Editor AFTER
--    database_setup.sql has been executed.
-- 2. Safe and non-destructive: does NOT drop or reset any Phase 1 tables.
-- ============================================================================


-- ============================================================================
-- SECTION 1: ADDITIVE COLUMNS ON EXISTING TABLES
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'banners' AND column_name = 'placement'
  ) THEN
    ALTER TABLE public.banners
      ADD COLUMN placement TEXT NOT NULL DEFAULT 'promo'
      CHECK (placement IN ('announcement', 'hero', 'promo', 'occasion'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'coupons' AND column_name = 'is_public_offer'
  ) THEN
    ALTER TABLE public.coupons
      ADD COLUMN is_public_offer BOOLEAN NOT NULL DEFAULT true;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'coupons' AND column_name = 'applicable_category_ids'
  ) THEN
    ALTER TABLE public.coupons
      ADD COLUMN applicable_category_ids UUID[] NOT NULL DEFAULT '{}'::uuid[];
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'coupons' AND column_name = 'applicable_product_ids'
  ) THEN
    ALTER TABLE public.coupons
      ADD COLUMN applicable_product_ids UUID[] NOT NULL DEFAULT '{}'::uuid[];
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'guest_lookup_token'
  ) THEN
    ALTER TABLE public.orders
      ADD COLUMN guest_lookup_token TEXT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'idempotency_key'
  ) THEN
    ALTER TABLE public.orders
      ADD COLUMN idempotency_key TEXT UNIQUE;
  END IF;
END $$;


-- ============================================================================
-- SECTION 2: NEW PHASE 2 TABLES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.collections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  description TEXT,
  image_url TEXT,
  image_storage_path TEXT,
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.collection_products (
  collection_id UUID NOT NULL REFERENCES public.collections(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  display_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (collection_id, product_id)
);

CREATE TABLE IF NOT EXISTS public.carts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID UNIQUE NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.cart_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cart_id UUID NOT NULL REFERENCES public.carts(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  variant_id UUID REFERENCES public.product_variants(id) ON DELETE CASCADE,
  customization_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  customization_hash TEXT NOT NULL DEFAULT '',
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_cart_item_variant_custom UNIQUE NULLS NOT DISTINCT (cart_id, product_id, variant_id, customization_hash)
);

CREATE TABLE IF NOT EXISTS public.wishlists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (customer_id, product_id)
);

CREATE TABLE IF NOT EXISTS public.product_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title TEXT,
  comment TEXT NOT NULL CHECK (char_length(trim(comment)) >= 3),
  reviewer_name TEXT NOT NULL DEFAULT '',
  is_verified_purchase BOOLEAN NOT NULL DEFAULT false,
  is_approved BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (product_id, customer_id)
);

CREATE TABLE IF NOT EXISTS public.newsletter_subscribers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  consent_given BOOLEAN NOT NULL DEFAULT true CHECK (consent_given = true),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- ============================================================================
-- SECTION 3: INDEXES AND TRIGGERS FOR PHASE 2 TABLES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_collections_active_order ON public.collections (is_active, display_order);
CREATE INDEX IF NOT EXISTS idx_cart_items_cart_id ON public.cart_items (cart_id);
CREATE INDEX IF NOT EXISTS idx_wishlists_customer_id ON public.wishlists (customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_product_reviews_product ON public.product_reviews (product_id, is_approved, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_number_token ON public.orders (order_number, guest_lookup_token);

DO $$
DECLARE
  tbl TEXT;
  tbls TEXT[] := ARRAY['collections', 'carts', 'cart_items', 'product_reviews'];
BEGIN
  FOREACH tbl IN ARRAY tbls LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I', tbl, tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()',
      tbl, tbl
    );
  END LOOP;
END $$;

-- Ensure only one default address exists per customer
CREATE OR REPLACE FUNCTION public.ensure_single_default_address()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.is_default = true THEN
    UPDATE public.customer_addresses
    SET is_default = false
    WHERE customer_id = NEW.customer_id
      AND id <> NEW.id
      AND is_default = true;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_customer_addresses_default ON public.customer_addresses;
CREATE TRIGGER trg_customer_addresses_default
  BEFORE INSERT OR UPDATE ON public.customer_addresses
  FOR EACH ROW
  WHEN (NEW.is_default = true)
  EXECUTE FUNCTION public.ensure_single_default_address();


-- ============================================================================
-- SECTION 4: CUSTOMER SIGNUP TRIGGER & PROFILE PROVISIONING RPC
-- ============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_customer_role_id SMALLINT;
  v_full_name TEXT;
  v_phone TEXT;
BEGIN
  v_full_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    split_part(COALESCE(NEW.email, ''), '@', 1)
  );
  v_phone := COALESCE(NEW.phone, NULLIF(trim(NEW.raw_user_meta_data ->> 'phone'), ''));

  INSERT INTO public.profiles (id, full_name, email, phone)
  VALUES (NEW.id, v_full_name, NEW.email, v_phone)
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        full_name = CASE WHEN public.profiles.full_name = '' THEN EXCLUDED.full_name ELSE public.profiles.full_name END,
        phone = COALESCE(public.profiles.phone, EXCLUDED.phone);

  -- Assign 'customer' role automatically if the user has no role assigned yet
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = NEW.id) THEN
    SELECT id INTO v_customer_role_id FROM public.roles WHERE code = 'customer';
    IF v_customer_role_id IS NOT NULL THEN
      INSERT INTO public.user_roles (user_id, role_id)
      VALUES (NEW.id, v_customer_role_id)
      ON CONFLICT DO NOTHING;
    END IF;
  END IF;

  -- Create linked customer record
  INSERT INTO public.customers (profile_id, full_name, email, phone)
  VALUES (NEW.id, v_full_name, NEW.email, v_phone)
  ON CONFLICT (profile_id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- Safe RPC to ensure an authenticated user has a linked customers row
CREATE OR REPLACE FUNCTION public.ensure_customer_profile()
RETURNS public.customers
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_profile public.profiles;
  v_customer public.customers;
  v_customer_role_id SMALLINT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND THEN
    INSERT INTO public.profiles (id, full_name, email, phone)
    SELECT
      u.id,
      COALESCE(NULLIF(trim(u.raw_user_meta_data ->> 'full_name'), ''), split_part(COALESCE(u.email, 'Customer'), '@', 1)),
      u.email,
      COALESCE(u.phone, NULLIF(trim(u.raw_user_meta_data ->> 'phone'), ''))
    FROM auth.users u
    WHERE u.id = v_uid
    ON CONFLICT (id) DO NOTHING;

    SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'User profile not found';
    END IF;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = v_uid) THEN
    SELECT id INTO v_customer_role_id FROM public.roles WHERE code = 'customer';
    IF v_customer_role_id IS NOT NULL THEN
      INSERT INTO public.user_roles (user_id, role_id)
      VALUES (v_uid, v_customer_role_id)
      ON CONFLICT DO NOTHING;
    END IF;
  END IF;

  SELECT * INTO v_customer FROM public.customers WHERE profile_id = v_uid;
  IF NOT FOUND THEN
    INSERT INTO public.customers (profile_id, full_name, email, phone)
    VALUES (
      v_uid,
      COALESCE(NULLIF(trim(v_profile.full_name), ''), split_part(COALESCE(v_profile.email, 'Customer'), '@', 1)),
      v_profile.email,
      v_profile.phone
    )
    RETURNING * INTO v_customer;
  END IF;

  RETURN v_customer;
END;
$$;


-- ============================================================================
-- SECTION 5: SERVER-AUTHORITATIVE PRICING, COUPON, CHECKOUT & ORDER RPCs
-- ============================================================================
CREATE OR REPLACE FUNCTION public.compute_effective_product_price(
  p_selling_price NUMERIC,
  p_mrp NUMERIC,
  p_discount_active BOOLEAN,
  p_discount_type public.discount_type,
  p_discount_value NUMERIC,
  p_discount_start_at TIMESTAMPTZ,
  p_discount_end_at TIMESTAMPTZ,
  p_variant_adjustment NUMERIC DEFAULT 0,
  p_variant_override NUMERIC DEFAULT NULL
)
RETURNS TABLE (
  base_unit_price NUMERIC(12, 2),
  effective_unit_price NUMERIC(12, 2),
  display_mrp NUMERIC(12, 2),
  discount_per_unit NUMERIC(12, 2)
)
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  v_base NUMERIC(12, 2);
  v_eff NUMERIC(12, 2);
  v_mrp NUMERIC(12, 2);
  v_disc_live BOOLEAN;
BEGIN
  v_base := ROUND(GREATEST(COALESCE(p_variant_override, p_selling_price + COALESCE(p_variant_adjustment, 0)), 0), 2);
  v_eff := v_base;

  v_disc_live := COALESCE(p_discount_active, false)
    AND p_discount_value IS NOT NULL
    AND p_discount_value > 0
    AND (p_discount_start_at IS NULL OR now() >= p_discount_start_at)
    AND (p_discount_end_at IS NULL OR now() <= p_discount_end_at);

  IF v_disc_live THEN
    IF p_discount_type = 'percentage' THEN
      v_eff := ROUND(GREATEST(v_base - (v_base * p_discount_value / 100.0), 0), 2);
    ELSIF p_discount_type = 'fixed_amount' THEN
      v_eff := ROUND(GREATEST(v_base - p_discount_value, 0), 2);
    END IF;
  END IF;

  IF p_mrp IS NOT NULL AND p_mrp > v_eff THEN
    v_mrp := ROUND(GREATEST(p_mrp, v_base), 2);
  ELSIF v_base > v_eff THEN
    v_mrp := v_base;
  ELSE
    v_mrp := NULL;
  END IF;

  RETURN QUERY SELECT v_base, v_eff, v_mrp, ROUND(GREATEST(COALESCE(v_mrp, v_base) - v_eff, 0), 2);
END;
$$;

-- Server-side coupon validation RPC
CREATE OR REPLACE FUNCTION public.validate_coupon_for_cart(
  p_code TEXT,
  p_subtotal NUMERIC,
  p_customer_id UUID DEFAULT NULL,
  p_category_ids UUID[] DEFAULT '{}'::uuid[],
  p_product_ids UUID[] DEFAULT '{}'::uuid[]
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean TEXT := upper(trim(COALESCE(p_code, '')));
  v_coupon public.coupons;
  v_customer_id UUID := p_customer_id;
  v_customer_uses INTEGER := 0;
  v_discount NUMERIC(12, 2) := 0;
BEGIN
  IF v_clean = '' THEN
    RETURN jsonb_build_object('valid', false, 'message', 'Enter a coupon code.');
  END IF;

  IF v_customer_id IS NULL AND auth.uid() IS NOT NULL THEN
    SELECT id INTO v_customer_id FROM public.customers WHERE profile_id = auth.uid();
  END IF;

  SELECT * INTO v_coupon
  FROM public.coupons
  WHERE code = v_clean;

  IF NOT FOUND OR v_coupon.is_active = false THEN
    RETURN jsonb_build_object('valid', false, 'message', 'Coupon code is invalid or inactive.');
  END IF;

  IF now() < v_coupon.valid_from THEN
    RETURN jsonb_build_object('valid', false, 'message', 'This coupon is not active yet.');
  END IF;

  IF now() > v_coupon.valid_until THEN
    RETURN jsonb_build_object('valid', false, 'message', 'This coupon has expired.');
  END IF;

  IF v_coupon.usage_limit IS NOT NULL AND v_coupon.times_used >= v_coupon.usage_limit THEN
    RETURN jsonb_build_object('valid', false, 'message', 'This coupon has reached its usage limit.');
  END IF;

  IF v_customer_id IS NOT NULL AND v_coupon.per_customer_limit IS NOT NULL THEN
    SELECT count(*) INTO v_customer_uses
    FROM public.orders
    WHERE customer_id = v_customer_id
      AND coupon_id = v_coupon.id
      AND order_status <> 'cancelled';

    IF v_customer_uses >= v_coupon.per_customer_limit THEN
      RETURN jsonb_build_object('valid', false, 'message', 'You have already reached the usage limit for this coupon.');
    END IF;
  END IF;

  IF COALESCE(p_subtotal, 0) < v_coupon.min_order_amount THEN
    RETURN jsonb_build_object(
      'valid', false,
      'message', format('Minimum order amount of ₹%s is required for this coupon.', to_char(v_coupon.min_order_amount, 'FM999999990.00'))
    );
  END IF;

  IF cardinality(v_coupon.applicable_category_ids) > 0 THEN
    IF NOT (COALESCE(p_category_ids, '{}'::uuid[]) && v_coupon.applicable_category_ids) THEN
      RETURN jsonb_build_object('valid', false, 'message', 'This coupon does not apply to the categories in your cart.');
    END IF;
  END IF;

  IF cardinality(v_coupon.applicable_product_ids) > 0 THEN
    IF NOT (COALESCE(p_product_ids, '{}'::uuid[]) && v_coupon.applicable_product_ids) THEN
      RETURN jsonb_build_object('valid', false, 'message', 'This coupon does not apply to the products in your cart.');
    END IF;
  END IF;

  IF v_coupon.discount_type = 'percentage' THEN
    v_discount := ROUND(COALESCE(p_subtotal, 0) * v_coupon.discount_value / 100.0, 2);
  ELSE
    v_discount := ROUND(v_coupon.discount_value, 2);
  END IF;

  IF v_coupon.max_discount_amount IS NOT NULL THEN
    v_discount := LEAST(v_discount, v_coupon.max_discount_amount);
  END IF;

  v_discount := LEAST(v_discount, GREATEST(COALESCE(p_subtotal, 0), 0));

  RETURN jsonb_build_object(
    'valid', true,
    'message', 'Coupon applied successfully.',
    'coupon_id', v_coupon.id,
    'code', v_coupon.code,
    'description', v_coupon.description,
    'discount_type', v_coupon.discount_type,
    'discount_value', v_coupon.discount_value,
    'discount_amount', v_discount
  );
END;
$$;

-- Trusted server-side checkout totals preview RPC
CREATE OR REPLACE FUNCTION public.preview_checkout_totals(
  p_items JSONB,
  p_fulfilment_type public.fulfilment_type DEFAULT 'delivery',
  p_postal_code TEXT DEFAULT NULL,
  p_coupon_code TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_settings public.business_settings;
  v_customer_id UUID;
  v_item JSONB;
  v_prod public.products;
  v_var public.product_variants;
  v_inv public.inventory_items;
  v_opt public.product_customization_options;
  v_custom JSONB;
  v_custom_arr JSONB;
  v_custom_extra NUMERIC(12, 2);
  v_qty INTEGER;
  v_price_rec RECORD;
  v_unit_price NUMERIC(12, 2);
  v_line_subtotal NUMERIC(12, 2);
  v_subtotal NUMERIC(12, 2) := 0;
  v_discount_amount NUMERIC(12, 2) := 0;
  v_delivery_charge NUMERIC(12, 2) := 0;
  v_tax_amount NUMERIC(12, 2) := 0;
  v_total_amount NUMERIC(12, 2) := 0;
  v_zone public.delivery_zones;
  v_coupon_res JSONB := NULL;
  v_errors TEXT[] := '{}'::text[];
  v_item_results JSONB := '[]'::jsonb;
  v_cat_ids UUID[] := '{}'::uuid[];
  v_prod_ids UUID[] := '{}'::uuid[];
  v_tax_comp RECORD;
  v_tax_breakdown JSONB := '[]'::jsonb;
  v_line_taxable NUMERIC(12, 2);
  v_line_tax NUMERIC(12, 2);
  v_item_tax_rate NUMERIC(8, 4);
  v_tax_cfg public.tax_configurations;
BEGIN
  SELECT * INTO v_settings FROM public.business_settings WHERE singleton_key = 'default';

  IF auth.uid() IS NOT NULL THEN
    SELECT id INTO v_customer_id FROM public.customers WHERE profile_id = auth.uid();
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RETURN jsonb_build_object(
      'valid', false,
      'errors', ARRAY['Your cart is empty.'],
      'items', '[]'::jsonb,
      'subtotal_amount', 0,
      'discount_amount', 0,
      'delivery_charge', 0,
      'tax_amount', 0,
      'total_amount', 0
    );
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_qty := COALESCE((v_item ->> 'quantity')::integer, 0);
    IF v_qty <= 0 THEN
      v_errors := array_append(v_errors, 'Invalid item quantity.');
      CONTINUE;
    END IF;

    SELECT * INTO v_prod
    FROM public.products
    WHERE id = (v_item ->> 'product_id')::uuid AND is_active = true;

    IF NOT FOUND THEN
      v_errors := array_append(v_errors, 'One or more products are no longer available.');
      CONTINUE;
    END IF;

    v_cat_ids := array_append(v_cat_ids, v_prod.category_id);
    v_prod_ids := array_append(v_prod_ids, v_prod.id);

    v_var := NULL;
    IF NULLIF(v_item ->> 'variant_id', '') IS NOT NULL THEN
      SELECT * INTO v_var
      FROM public.product_variants
      WHERE id = (v_item ->> 'variant_id')::uuid
        AND product_id = v_prod.id
        AND is_active = true
        AND is_available = true;

      IF NOT FOUND THEN
        v_errors := array_append(v_errors, format('Selected variant for "%s" is unavailable.', v_prod.name));
        CONTINUE;
      END IF;
    END IF;

    -- Stock check (variant first, then product-level fallback)
    SELECT * INTO v_inv
    FROM public.inventory_items
    WHERE product_id = v_prod.id
      AND (variant_id IS NOT DISTINCT FROM v_var.id)
    LIMIT 1;

    IF NOT FOUND AND v_var.id IS NOT NULL THEN
      SELECT * INTO v_inv
      FROM public.inventory_items
      WHERE product_id = v_prod.id AND variant_id IS NULL
      LIMIT 1;
    END IF;

    IF FOUND AND v_inv.track_inventory = true AND v_inv.allow_backorder = false THEN
      IF v_inv.available_quantity < v_qty THEN
        v_errors := array_append(
          v_errors,
          format('Insufficient stock for "%s" (available: %s).', v_prod.name, v_inv.available_quantity)
        );
      END IF;
    END IF;

    -- Recompute customization surcharges from DB
    v_custom_extra := 0;
    v_custom_arr := COALESCE(v_item -> 'customizations', '[]'::jsonb);

    FOR v_opt IN
      SELECT * FROM public.product_customization_options
      WHERE product_id = v_prod.id AND is_active = true
    LOOP
      SELECT elem INTO v_custom
      FROM jsonb_array_elements(v_custom_arr) elem
      WHERE elem ->> 'option_key' = v_opt.option_key
      LIMIT 1;

      IF v_opt.is_required AND (v_custom IS NULL OR NULLIF(trim(COALESCE(v_custom ->> 'value', '')), '') IS NULL OR (v_opt.field_type = 'boolean' AND (v_custom ->> 'value') <> 'true')) THEN
        v_errors := array_append(v_errors, format('"%s" requires "%s".', v_prod.name, v_opt.option_label));
      END IF;

      IF v_custom IS NOT NULL AND NULLIF(trim(COALESCE(v_custom ->> 'value', '')), '') IS NOT NULL THEN
        IF v_opt.field_type = 'boolean' THEN
          IF (v_custom ->> 'value') = 'true' THEN
            v_custom_extra := v_custom_extra + v_opt.extra_price;
          END IF;
        ELSE
          v_custom_extra := v_custom_extra + v_opt.extra_price;
        END IF;
      END IF;
    END LOOP;

    SELECT * INTO v_price_rec
    FROM public.compute_effective_product_price(
      v_prod.selling_price,
      v_prod.mrp,
      v_prod.discount_active,
      v_prod.discount_type,
      v_prod.discount_value,
      v_prod.discount_start_at,
      v_prod.discount_end_at,
      COALESCE(v_var.price_adjustment, 0),
      v_var.selling_price_override
    );

    v_unit_price := ROUND(v_price_rec.effective_unit_price + v_custom_extra, 2);
    v_line_subtotal := ROUND(v_unit_price * v_qty, 2);
    v_subtotal := v_subtotal + v_line_subtotal;

    v_item_results := v_item_results || jsonb_build_object(
      'product_id', v_prod.id,
      'variant_id', v_var.id,
      'name', v_prod.name,
      'variant_name', v_var.variant_name,
      'sku', COALESCE(v_var.sku, v_prod.sku),
      'quantity', v_qty,
      'unit_price', v_unit_price,
      'base_unit_price', v_price_rec.base_unit_price,
      'display_mrp', v_price_rec.display_mrp,
      'customization_extra', v_custom_extra,
      'customizations', v_custom_arr,
      'line_subtotal', v_line_subtotal,
      'tax_configuration_id', v_prod.tax_configuration_id
    );
  END LOOP;

  -- Coupon validation
  IF NULLIF(trim(COALESCE(p_coupon_code, '')), '') IS NOT NULL THEN
    v_coupon_res := public.validate_coupon_for_cart(p_coupon_code, v_subtotal, v_customer_id, v_cat_ids, v_prod_ids);
    IF (v_coupon_res ->> 'valid')::boolean THEN
      v_discount_amount := (v_coupon_res ->> 'discount_amount')::numeric;
    ELSE
      v_errors := array_append(v_errors, v_coupon_res ->> 'message');
    END IF;
  END IF;

  v_zone := NULL;
  -- Delivery / Pickup check
  IF p_fulfilment_type = 'pickup' THEN
    IF NOT COALESCE(v_settings.pickup_enabled, false) THEN
      v_errors := array_append(v_errors, 'Customer pickup is currently unavailable.');
    END IF;
    v_delivery_charge := 0;
  ELSE
    IF NULLIF(trim(COALESCE(p_postal_code, '')), '') IS NOT NULL THEN
      SELECT * INTO v_zone
      FROM public.delivery_zones
      WHERE is_active = true
        AND trim(p_postal_code) = ANY(postal_codes)
      LIMIT 1;

      IF NOT FOUND THEN
        v_errors := array_append(v_errors, format('Sorry, we do not deliver to postal code %s yet.', trim(p_postal_code)));
      ELSE
        IF v_subtotal < v_zone.min_order_amount THEN
          v_errors := array_append(
            v_errors,
            format('Minimum order for %s is ₹%s.', v_zone.zone_name, to_char(v_zone.min_order_amount, 'FM999999990.00'))
          );
        END IF;

        IF v_zone.free_delivery_above IS NOT NULL AND v_subtotal >= v_zone.free_delivery_above THEN
          v_delivery_charge := 0;
        ELSE
          v_delivery_charge := v_zone.delivery_charge;
        END IF;
      END IF;
    END IF;
  END IF;

  -- Tax Calculation (ONLY when business confirms GST registration & product has active tax_configuration)
  IF COALESCE(v_settings.is_gst_registered, false) = true AND v_subtotal > 0 THEN
    FOR v_item IN SELECT * FROM jsonb_array_elements(v_item_results) LOOP
      IF NULLIF(v_item ->> 'tax_configuration_id', '') IS NOT NULL THEN
        SELECT * INTO v_tax_cfg
        FROM public.tax_configurations
        WHERE id = (v_item ->> 'tax_configuration_id')::uuid
          AND is_active = true
          AND tax_type <> 'none'
          AND (effective_from IS NULL OR CURRENT_DATE >= effective_from)
          AND (effective_to IS NULL OR CURRENT_DATE <= effective_to);

        IF FOUND THEN
          v_line_taxable := ROUND(
            (v_item ->> 'line_subtotal')::numeric * GREATEST(v_subtotal - v_discount_amount, 0) / v_subtotal,
            2
          );
          FOR v_tax_comp IN
            SELECT component_type, rate_percent
            FROM public.tax_components
            WHERE tax_configuration_id = v_tax_cfg.id
              AND is_active = true
              AND component_type <> 'NONE'
              AND (
                (v_tax_cfg.is_intra_state_default = true AND component_type IN ('CGST', 'SGST'))
                OR (v_tax_cfg.is_intra_state_default = false AND component_type = 'IGST')
              )
          LOOP
            v_line_tax := ROUND(v_line_taxable * v_tax_comp.rate_percent / 100.0, 2);
            v_tax_amount := v_tax_amount + v_line_tax;
            v_tax_breakdown := v_tax_breakdown || jsonb_build_object(
              'component_type', v_tax_comp.component_type,
              'rate_percent', v_tax_comp.rate_percent,
              'taxable_amount', v_line_taxable,
              'tax_amount', v_line_tax
            );
          END LOOP;
        END IF;
      END IF;
    END LOOP;
  END IF;

  v_total_amount := ROUND(GREATEST(v_subtotal - v_discount_amount, 0) + v_delivery_charge + v_tax_amount, 2);

  RETURN jsonb_build_object(
    'valid', cardinality(v_errors) = 0,
    'errors', v_errors,
    'items', v_item_results,
    'subtotal_amount', v_subtotal,
    'discount_amount', v_discount_amount,
    'coupon', v_coupon_res,
    'delivery_zone', CASE WHEN v_zone.id IS NOT NULL THEN jsonb_build_object('id', v_zone.id, 'zone_name', v_zone.zone_name, 'city', v_zone.city, 'delivery_charge', v_delivery_charge, 'free_delivery_above', v_zone.free_delivery_above, 'min_order_amount', v_zone.min_order_amount) ELSE NULL END,
    'delivery_charge', v_delivery_charge,
    'tax_applicable', COALESCE(v_settings.is_gst_registered, false) AND v_tax_amount > 0,
    'tax_amount', v_tax_amount,
    'tax_breakdown', v_tax_breakdown,
    'total_amount', v_total_amount
  );
END;
$$;

-- Atomic server-side order placement RPC
CREATE OR REPLACE FUNCTION public.place_customer_order(p_payload JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_settings public.business_settings;
  v_idem_key TEXT := NULLIF(trim(COALESCE(p_payload ->> 'idempotency_key', '')), '');
  v_existing_order public.orders;
  v_customer public.customers;
  v_customer_id UUID := NULL;
  v_cust_name TEXT := trim(COALESCE(p_payload ->> 'customer_name', ''));
  v_cust_email TEXT := NULLIF(trim(COALESCE(p_payload ->> 'customer_email', '')), '');
  v_cust_phone TEXT := trim(COALESCE(p_payload ->> 'customer_phone', ''));
  v_fulfilment public.fulfilment_type := COALESCE((p_payload ->> 'fulfilment_type')::public.fulfilment_type, 'delivery');
  v_payment_method public.payment_method_type := COALESCE((p_payload ->> 'payment_method')::public.payment_method_type, 'cod');
  v_demo_payment_ref TEXT := NULLIF(trim(COALESCE(p_payload ->> 'demo_payment_reference', '')), '');
  v_address JSONB := p_payload -> 'delivery_address';
  v_postal_code TEXT := trim(COALESCE(p_payload -> 'delivery_address' ->> 'postal_code', ''));
  v_slot_id UUID := NULLIF(p_payload ->> 'delivery_slot_id', '')::uuid;
  v_scheduled_date DATE := NULLIF(p_payload ->> 'scheduled_date', '')::date;
  v_coupon_code TEXT := NULLIF(trim(COALESCE(p_payload ->> 'coupon_code', '')), '');
  v_notes TEXT := NULLIF(trim(COALESCE(p_payload ->> 'customer_notes', '')), '');
  v_items JSONB := p_payload -> 'items';
  v_preview JSONB;
  v_slot public.delivery_slots;
  v_slot_used INTEGER := 0;
  v_order_id UUID;
  v_order_number TEXT;
  v_lookup_token TEXT := replace(gen_random_uuid()::text, '-', '');
  v_item JSONB;
  v_orig_item JSONB;
  v_inv public.inventory_items;
  v_qty INTEGER;
  v_deduct INTEGER;
  v_prod public.products;
  v_var public.product_variants;
  v_coupon_id UUID := NULL;
  v_zone_id UUID := NULL;
  v_item_tax NUMERIC(12, 2);
  v_tax_cfg public.tax_configurations;
  v_tax_comp RECORD;
  v_item_tax_json JSONB;
  v_line_taxable NUMERIC(12, 2);
  v_subtotal NUMERIC(12, 2);
  v_discount NUMERIC(12, 2);
BEGIN
  -- 1. Idempotency check (prevents duplicate order submission)
  IF v_idem_key IS NOT NULL THEN
    SELECT * INTO v_existing_order FROM public.orders WHERE idempotency_key = v_idem_key;
    IF FOUND THEN
      RETURN jsonb_build_object(
        'order_id', v_existing_order.id,
        'order_number', v_existing_order.order_number,
        'guest_lookup_token', v_existing_order.guest_lookup_token,
        'total_amount', v_existing_order.total_amount,
        'order_status', v_existing_order.order_status,
        'payment_status', v_existing_order.payment_status,
        'created_at', v_existing_order.created_at
      );
    END IF;
  END IF;

  -- 2. Store status check
  SELECT * INTO v_settings FROM public.business_settings WHERE singleton_key = 'default';
  IF COALESCE(v_settings.store_status, 'open') <> 'open' THEN
    RAISE EXCEPTION 'Bite & Bliss is not accepting new orders at the moment (store status: %).', v_settings.store_status;
  END IF;

  -- 3. Online payment / Demo gateway handling
  IF v_payment_method = 'razorpay' AND v_demo_payment_ref IS NULL THEN
    RAISE EXCEPTION 'Please complete the online payment confirmation before placing the order.';
  END IF;

  -- 4. Resolve or create customer record (works for customers, staff, admin & guests)
  IF auth.uid() IS NOT NULL THEN
    SELECT * INTO v_customer FROM public.ensure_customer_profile();
    v_customer_id := v_customer.id;
    IF v_cust_name = '' THEN v_cust_name := v_customer.full_name; END IF;
    IF v_cust_email IS NULL THEN v_cust_email := v_customer.email; END IF;
    IF v_cust_phone = '' THEN v_cust_phone := COALESCE(v_customer.phone, ''); END IF;

    IF v_customer_id IS NOT NULL THEN
      UPDATE public.customers
      SET full_name = COALESCE(NULLIF(trim(full_name), ''), v_cust_name),
          email = COALESCE(NULLIF(trim(email), ''), v_cust_email),
          phone = COALESCE(NULLIF(trim(phone), ''), NULLIF(v_cust_phone, ''))
      WHERE id = v_customer_id;
    END IF;
  END IF;

  IF v_cust_name = '' OR v_cust_phone = '' THEN
    RAISE EXCEPTION 'Customer full name and phone number are required.';
  END IF;

  IF v_customer_id IS NULL THEN
    IF v_cust_email IS NOT NULL THEN
      SELECT id INTO v_customer_id
      FROM public.customers
      WHERE lower(email) = lower(v_cust_email)
      ORDER BY created_at ASC
      LIMIT 1;
    END IF;

    IF v_customer_id IS NULL THEN
      SELECT id INTO v_customer_id
      FROM public.customers
      WHERE phone = v_cust_phone
      ORDER BY created_at ASC
      LIMIT 1;
    END IF;

    IF v_customer_id IS NULL THEN
      INSERT INTO public.customers (profile_id, full_name, email, phone)
      VALUES (NULL, v_cust_name, v_cust_email, v_cust_phone)
      RETURNING id INTO v_customer_id;
    END IF;
  END IF;

  IF v_fulfilment = 'delivery' AND (v_address IS NULL OR v_postal_code = '' OR NULLIF(trim(COALESCE(v_address ->> 'address_line_1', '')), '') IS NULL) THEN
    RAISE EXCEPTION 'Complete delivery address and postal code are required.';
  END IF;

  IF v_fulfilment = 'delivery' AND v_customer_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.customer_addresses
      WHERE customer_id = v_customer_id
        AND address_line_1 = trim(v_address ->> 'address_line_1')
        AND postal_code = v_postal_code
    ) THEN
      INSERT INTO public.customer_addresses (
        customer_id, label, recipient_name, phone, address_line_1, address_line_2, landmark, city, state, postal_code, is_default
      )
      VALUES (
        v_customer_id,
        'Home',
        COALESCE(NULLIF(trim(v_address ->> 'recipient_name'), ''), v_cust_name),
        COALESCE(NULLIF(trim(v_address ->> 'phone'), ''), v_cust_phone),
        trim(v_address ->> 'address_line_1'),
        NULLIF(trim(COALESCE(v_address ->> 'address_line_2', '')), ''),
        NULLIF(trim(COALESCE(v_address ->> 'landmark', '')), ''),
        COALESCE(NULLIF(trim(v_address ->> 'city'), ''), ''),
        COALESCE(NULLIF(trim(v_address ->> 'state'), ''), ''),
        v_postal_code,
        NOT EXISTS (SELECT 1 FROM public.customer_addresses WHERE customer_id = v_customer_id)
      );
    END IF;
  END IF;

  -- 5. Delivery slot validation
  IF v_slot_id IS NOT NULL THEN
    SELECT * INTO v_slot FROM public.delivery_slots WHERE id = v_slot_id AND is_active = true FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Selected delivery time slot is not available.';
    END IF;

    IF v_scheduled_date IS NULL THEN
      RAISE EXCEPTION 'Scheduled date is required when selecting a delivery time slot.';
    END IF;

    IF v_scheduled_date < (now() AT TIME ZONE 'Asia/Kolkata')::date THEN
      RAISE EXCEPTION 'Scheduled date cannot be in the past.';
    END IF;

    IF v_slot.max_orders IS NOT NULL THEN
      SELECT count(*) INTO v_slot_used
      FROM public.orders
      WHERE delivery_slot_id = v_slot_id
        AND scheduled_date = v_scheduled_date
        AND order_status <> 'cancelled';

      IF v_slot_used >= v_slot.max_orders THEN
        RAISE EXCEPTION 'Selected delivery slot is fully booked for %.', v_scheduled_date;
      END IF;
    END IF;
  END IF;

  -- 6. Server-side preview & validation
  v_preview := public.preview_checkout_totals(v_items, v_fulfilment, v_postal_code, v_coupon_code);
  IF NOT COALESCE((v_preview ->> 'valid')::boolean, false) THEN
    RAISE EXCEPTION '%', COALESCE((v_preview -> 'errors' ->> 0), 'Checkout validation failed.');
  END IF;

  v_subtotal := (v_preview ->> 'subtotal_amount')::numeric;
  v_discount := (v_preview ->> 'discount_amount')::numeric;
  IF v_preview -> 'delivery_zone' IS NOT NULL AND v_preview -> 'delivery_zone' <> 'null'::jsonb THEN
    v_zone_id := (v_preview -> 'delivery_zone' ->> 'id')::uuid;
  END IF;

  -- Lock coupon if applied
  IF v_coupon_code IS NOT NULL AND v_preview -> 'coupon' IS NOT NULL AND (v_preview -> 'coupon' ->> 'valid')::boolean THEN
    v_coupon_id := (v_preview -> 'coupon' ->> 'coupon_id')::uuid;
    PERFORM 1 FROM public.coupons WHERE id = v_coupon_id FOR UPDATE;
  END IF;

  -- 7. Generate order number & insert order
  v_order_number := 'BB-' || to_char(now() AT TIME ZONE 'Asia/Kolkata', 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 5));

  INSERT INTO public.orders (
    order_number,
    customer_id,
    customer_name_snapshot,
    customer_email_snapshot,
    customer_phone_snapshot,
    fulfilment_type,
    delivery_address_snapshot,
    delivery_zone_id,
    delivery_slot_id,
    scheduled_date,
    coupon_id,
    coupon_code_snapshot,
    subtotal_amount,
    discount_amount,
    delivery_charge,
    tax_amount,
    total_amount,
    currency_code,
    payment_method,
    payment_status,
    order_status,
    customer_notes,
    guest_lookup_token,
    idempotency_key
  )
  VALUES (
    v_order_number,
    v_customer_id,
    v_cust_name,
    v_cust_email,
    v_cust_phone,
    v_fulfilment,
    CASE WHEN v_fulfilment = 'delivery' THEN v_address ELSE jsonb_build_object('pickup_address', v_settings.pickup_address) END,
    v_zone_id,
    v_slot_id,
    v_scheduled_date,
    v_coupon_id,
    CASE WHEN v_coupon_id IS NOT NULL THEN upper(v_coupon_code) ELSE NULL END,
    v_subtotal,
    v_discount,
    (v_preview ->> 'delivery_charge')::numeric,
    (v_preview ->> 'tax_amount')::numeric,
    (v_preview ->> 'total_amount')::numeric,
    COALESCE(v_settings.currency_code, 'INR'),
    v_payment_method,
    CASE
      WHEN v_payment_method = 'cod' THEN 'cod_pending'::public.payment_status_type
      WHEN v_payment_method = 'razorpay' AND v_demo_payment_ref IS NOT NULL THEN 'paid'::public.payment_status_type
      ELSE 'pending'::public.payment_status_type
    END,
    'placed'::public.order_status,
    v_notes,
    v_lookup_token,
    v_idem_key
  )
  RETURNING id INTO v_order_id;

  -- 8. Lock inventory, deduct stock, and insert order_items snapshots
  FOR v_item IN SELECT * FROM jsonb_array_elements(v_preview -> 'items') LOOP
    v_qty := (v_item ->> 'quantity')::integer;
    SELECT * INTO v_prod FROM public.products WHERE id = (v_item ->> 'product_id')::uuid;
    v_var := NULL;
    IF NULLIF(v_item ->> 'variant_id', '') IS NOT NULL THEN
      SELECT * INTO v_var FROM public.product_variants WHERE id = (v_item ->> 'variant_id')::uuid;
    END IF;

    -- Lock inventory item
    SELECT * INTO v_inv
    FROM public.inventory_items
    WHERE product_id = v_prod.id AND (variant_id IS NOT DISTINCT FROM v_var.id)
    FOR UPDATE;

    IF NOT FOUND AND v_var.id IS NOT NULL THEN
      SELECT * INTO v_inv
      FROM public.inventory_items
      WHERE product_id = v_prod.id AND variant_id IS NULL
      FOR UPDATE;
    END IF;

    IF FOUND AND v_inv.track_inventory = true THEN
      IF v_inv.allow_backorder = false AND v_inv.available_quantity < v_qty THEN
        RAISE EXCEPTION 'Insufficient stock for "%".', v_prod.name;
      END IF;
      v_deduct := LEAST(v_inv.available_quantity, v_qty);
      IF v_deduct > 0 THEN
        UPDATE public.inventory_items
        SET stock_quantity = stock_quantity - v_deduct
        WHERE id = v_inv.id;

        INSERT INTO public.inventory_movements (
          inventory_item_id, product_id, variant_id, movement_type,
          quantity_delta, previous_quantity, new_quantity, reason, reference_order_id, performed_by
        )
        VALUES (
          v_inv.id, v_inv.product_id, v_inv.variant_id, 'sale',
          -v_deduct, v_inv.stock_quantity, v_inv.stock_quantity - v_deduct,
          format('Order %s placed', v_order_number), v_order_id, auth.uid()
        );
      END IF;
    END IF;

    -- Line tax snapshot
    v_item_tax := 0;
    v_item_tax_json := '[]'::jsonb;
    IF COALESCE(v_settings.is_gst_registered, false) = true AND v_prod.tax_configuration_id IS NOT NULL AND v_subtotal > 0 THEN
      SELECT * INTO v_tax_cfg
      FROM public.tax_configurations
      WHERE id = v_prod.tax_configuration_id AND is_active = true AND tax_type <> 'none';

      IF FOUND THEN
        v_line_taxable := ROUND((v_item ->> 'line_subtotal')::numeric * GREATEST(v_subtotal - v_discount, 0) / v_subtotal, 2);
        FOR v_tax_comp IN
          SELECT component_type, rate_percent
          FROM public.tax_components
          WHERE tax_configuration_id = v_tax_cfg.id AND is_active = true AND component_type <> 'NONE'
            AND ((v_tax_cfg.is_intra_state_default = true AND component_type IN ('CGST', 'SGST')) OR (v_tax_cfg.is_intra_state_default = false AND component_type = 'IGST'))
        LOOP
          v_item_tax := v_item_tax + ROUND(v_line_taxable * v_tax_comp.rate_percent / 100.0, 2);
          v_item_tax_json := v_item_tax_json || jsonb_build_object(
            'component_type', v_tax_comp.component_type,
            'rate_percent', v_tax_comp.rate_percent,
            'taxable_amount', v_line_taxable,
            'tax_amount', ROUND(v_line_taxable * v_tax_comp.rate_percent / 100.0, 2)
          );
        END LOOP;
      END IF;
    END IF;

    INSERT INTO public.order_items (
      order_id, product_id, variant_id, product_name_snapshot, sku_snapshot,
      variant_snapshot, customization_snapshot, quantity, unit_price,
      discount_amount, tax_amount, tax_components_snapshot, line_total
    )
    VALUES (
      v_order_id,
      v_prod.id,
      v_var.id,
      v_prod.name,
      COALESCE(v_var.sku, v_prod.sku),
      CASE WHEN v_var.id IS NOT NULL THEN jsonb_build_object('variant_name', v_var.variant_name, 'weight_label', v_var.weight_label, 'flavour', v_var.flavour, 'is_eggless', v_var.is_eggless) ELSE '{}'::jsonb END,
      COALESCE(v_item -> 'customizations', '[]'::jsonb),
      v_qty,
      (v_item ->> 'unit_price')::numeric,
      0,
      v_item_tax,
      v_item_tax_json,
      ROUND((v_item ->> 'line_subtotal')::numeric + v_item_tax, 2)
    );
  END LOOP;

  -- 9. Initial order status history
  INSERT INTO public.order_status_history (order_id, from_status, to_status, note, changed_by)
  VALUES (v_order_id, NULL, 'placed', 'Order placed via storefront', auth.uid());

  -- 10. Increment coupon usage
  IF v_coupon_id IS NOT NULL THEN
    UPDATE public.coupons SET times_used = times_used + 1 WHERE id = v_coupon_id;
  END IF;

  -- 11. Clear authenticated customer's DB cart
  IF v_customer_id IS NOT NULL THEN
    DELETE FROM public.cart_items
    WHERE cart_id IN (SELECT id FROM public.carts WHERE customer_id = v_customer_id);
  END IF;

  -- 12. Notify admins
  INSERT INTO public.notifications (recipient_user_id, title, message, notification_type, entity_type, entity_id)
  VALUES (
    NULL,
    format('New Order %s', v_order_number),
    format('%s placed a %s order of ₹%s.', v_cust_name, v_fulfilment::text, to_char((v_preview ->> 'total_amount')::numeric, 'FM999999990.00')),
    'order',
    'orders',
    v_order_id
  );

  RETURN jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'guest_lookup_token', v_lookup_token,
    'total_amount', (v_preview ->> 'total_amount')::numeric,
    'order_status', 'placed',
    'payment_status', CASE
      WHEN v_payment_method = 'cod' THEN 'cod_pending'
      WHEN v_payment_method = 'razorpay' AND v_demo_payment_ref IS NOT NULL THEN 'paid'
      ELSE 'pending'
    END,
    'created_at', now()
  );
END;
$$;

-- Guest / Token order tracking lookup RPC
CREATE OR REPLACE FUNCTION public.get_guest_order_receipt(
  p_order_number TEXT,
  p_lookup_token TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders;
  v_items JSONB;
  v_history JSONB;
BEGIN
  SELECT * INTO v_order
  FROM public.orders
  WHERE upper(order_number) = upper(trim(COALESCE(p_order_number, '')))
    AND guest_lookup_token = trim(COALESCE(p_lookup_token, ''));

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT COALESCE(jsonb_agg(to_jsonb(oi.*)), '[]'::jsonb) INTO v_items
  FROM public.order_items oi WHERE oi.order_id = v_order.id;

  SELECT COALESCE(jsonb_agg(to_jsonb(h.*) ORDER BY h.created_at DESC), '[]'::jsonb) INTO v_history
  FROM public.order_status_history h WHERE h.order_id = v_order.id;

  RETURN to_jsonb(v_order) || jsonb_build_object(
    'order_items', v_items,
    'order_status_history', v_history
  );
END;
$$;

-- Customer self-service order cancellation (allowed only while status = 'placed')
CREATE OR REPLACE FUNCTION public.request_customer_order_cancellation(
  p_order_id UUID,
  p_reason TEXT DEFAULT 'Cancelled by customer'
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders;
  v_updated public.orders;
  v_mov RECORD;
  v_inv public.inventory_items;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT o.* INTO v_order
  FROM public.orders o
  JOIN public.customers c ON c.id = o.customer_id
  WHERE o.id = p_order_id
    AND c.profile_id = auth.uid()
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found or access denied';
  END IF;

  IF v_order.order_status <> 'placed' THEN
    RAISE EXCEPTION 'Only newly placed orders can be cancelled online. Please contact support for assistance.';
  END IF;

  UPDATE public.orders
  SET order_status = 'cancelled'
  WHERE id = p_order_id
  RETURNING * INTO v_updated;

  INSERT INTO public.order_status_history (order_id, from_status, to_status, note, changed_by)
  VALUES (p_order_id, v_order.order_status, 'cancelled', COALESCE(NULLIF(trim(p_reason), ''), 'Cancelled by customer'), auth.uid());

  -- Restore deducted inventory movements for this order
  FOR v_mov IN
    SELECT * FROM public.inventory_movements
    WHERE reference_order_id = p_order_id AND movement_type = 'sale'
  LOOP
    SELECT * INTO v_inv FROM public.inventory_items WHERE id = v_mov.inventory_item_id FOR UPDATE;
    IF FOUND THEN
      UPDATE public.inventory_items
      SET stock_quantity = stock_quantity + ABS(v_mov.quantity_delta)
      WHERE id = v_inv.id;

      INSERT INTO public.inventory_movements (
        inventory_item_id, product_id, variant_id, movement_type,
        quantity_delta, previous_quantity, new_quantity, reason, reference_order_id, performed_by
      )
      VALUES (
        v_inv.id, v_inv.product_id, v_inv.variant_id, 'release',
        ABS(v_mov.quantity_delta), v_inv.stock_quantity, v_inv.stock_quantity + ABS(v_mov.quantity_delta),
        format('Order %s cancelled by customer', v_order.order_number), p_order_id, auth.uid()
      );
    END IF;
  END LOOP;

  INSERT INTO public.notifications (recipient_user_id, title, message, notification_type, entity_type, entity_id)
  VALUES (
    NULL,
    format('Order %s Cancelled', v_order.order_number),
    format('Customer cancelled order %s.', v_order.order_number),
    'order',
    'orders',
    p_order_id
  );

  RETURN v_updated;
END;
$$;

-- Verified-purchase aware review submission RPC
CREATE OR REPLACE FUNCTION public.submit_product_review(
  p_product_id UUID,
  p_rating SMALLINT,
  p_title TEXT DEFAULT NULL,
  p_comment TEXT DEFAULT ''
)
RETURNS public.product_reviews
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_customer public.customers;
  v_verified_order_id UUID;
  v_review public.product_reviews;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Please sign in to submit a review.';
  END IF;

  SELECT * INTO v_customer FROM public.ensure_customer_profile();

  IF p_rating < 1 OR p_rating > 5 THEN
    RAISE EXCEPTION 'Rating must be between 1 and 5.';
  END IF;

  IF char_length(trim(COALESCE(p_comment, ''))) < 3 THEN
    RAISE EXCEPTION 'Please enter a review comment.';
  END IF;

  SELECT o.id INTO v_verified_order_id
  FROM public.orders o
  JOIN public.order_items oi ON oi.order_id = o.id
  WHERE o.customer_id = v_customer.id
    AND oi.product_id = p_product_id
    AND o.order_status = 'completed'
  ORDER BY o.created_at DESC
  LIMIT 1;

  INSERT INTO public.product_reviews (
    product_id, customer_id, order_id, rating, title, comment,
    reviewer_name, is_verified_purchase, is_approved
  )
  VALUES (
    p_product_id,
    v_customer.id,
    v_verified_order_id,
    p_rating,
    NULLIF(trim(COALESCE(p_title, '')), ''),
    trim(p_comment),
    COALESCE(NULLIF(trim(v_customer.full_name), ''), 'Verified Customer'),
    v_verified_order_id IS NOT NULL,
    true
  )
  ON CONFLICT (product_id, customer_id) DO UPDATE
    SET rating = EXCLUDED.rating,
        title = EXCLUDED.title,
        comment = EXCLUDED.comment,
        order_id = COALESCE(EXCLUDED.order_id, public.product_reviews.order_id),
        is_verified_purchase = public.product_reviews.is_verified_purchase OR EXCLUDED.is_verified_purchase
  RETURNING * INTO v_review;

  RETURN v_review;
END;
$$;


-- ============================================================================
-- SECTION 6: RLS ENABLEMENT AND STOREFRONT / CUSTOMER POLICIES
-- ============================================================================
ALTER TABLE public.collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collection_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.carts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wishlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.newsletter_subscribers ENABLE ROW LEVEL SECURITY;

-- Public Storefront Catalogue & Config SELECT (anon + authenticated)
DROP POLICY IF EXISTS "public_business_settings_read" ON public.business_settings;
CREATE POLICY "public_business_settings_read"
  ON public.business_settings FOR SELECT TO anon, authenticated
  USING (singleton_key = 'default');

DROP POLICY IF EXISTS "public_categories_read" ON public.categories;
CREATE POLICY "public_categories_read"
  ON public.categories FOR SELECT TO anon, authenticated
  USING (is_active = true);

DROP POLICY IF EXISTS "public_products_read" ON public.products;
CREATE POLICY "public_products_read"
  ON public.products FOR SELECT TO anon, authenticated
  USING (is_active = true);

DROP POLICY IF EXISTS "public_product_images_read" ON public.product_images;
CREATE POLICY "public_product_images_read"
  ON public.product_images FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id AND p.is_active = true));

DROP POLICY IF EXISTS "public_product_variants_read" ON public.product_variants;
CREATE POLICY "public_product_variants_read"
  ON public.product_variants FOR SELECT TO anon, authenticated
  USING (
    is_active = true
    AND EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id AND p.is_active = true)
  );

DROP POLICY IF EXISTS "public_product_customizations_read" ON public.product_customization_options;
CREATE POLICY "public_product_customizations_read"
  ON public.product_customization_options FOR SELECT TO anon, authenticated
  USING (
    is_active = true
    AND EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id AND p.is_active = true)
  );

DROP POLICY IF EXISTS "public_inventory_availability_read" ON public.inventory_items;
CREATE POLICY "public_inventory_availability_read"
  ON public.inventory_items FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id AND p.is_active = true));

DROP POLICY IF EXISTS "public_banners_read" ON public.banners;
CREATE POLICY "public_banners_read"
  ON public.banners FOR SELECT TO anon, authenticated
  USING (
    is_active = true
    AND (start_at IS NULL OR now() >= start_at)
    AND (end_at IS NULL OR now() <= end_at)
  );

DROP POLICY IF EXISTS "public_delivery_zones_read" ON public.delivery_zones;
CREATE POLICY "public_delivery_zones_read"
  ON public.delivery_zones FOR SELECT TO anon, authenticated
  USING (is_active = true);

DROP POLICY IF EXISTS "public_delivery_slots_read" ON public.delivery_slots;
CREATE POLICY "public_delivery_slots_read"
  ON public.delivery_slots FOR SELECT TO anon, authenticated
  USING (is_active = true);

DROP POLICY IF EXISTS "public_tax_configurations_read" ON public.tax_configurations;
CREATE POLICY "public_tax_configurations_read"
  ON public.tax_configurations FOR SELECT TO anon, authenticated
  USING (is_active = true);

DROP POLICY IF EXISTS "public_tax_components_read" ON public.tax_components;
CREATE POLICY "public_tax_components_read"
  ON public.tax_components FOR SELECT TO anon, authenticated
  USING (
    is_active = true
    AND EXISTS (SELECT 1 FROM public.tax_configurations tc WHERE tc.id = tax_configuration_id AND tc.is_active = true)
  );

DROP POLICY IF EXISTS "public_coupons_read" ON public.coupons;
CREATE POLICY "public_coupons_read"
  ON public.coupons FOR SELECT TO anon, authenticated
  USING (is_active = true AND is_public_offer = true AND valid_until >= now());

-- Collections
DROP POLICY IF EXISTS "collections_public_read" ON public.collections;
CREATE POLICY "collections_public_read"
  ON public.collections FOR SELECT TO anon, authenticated
  USING (is_active = true OR public.has_permission('products.view'));

DROP POLICY IF EXISTS "collections_admin_manage" ON public.collections;
CREATE POLICY "collections_admin_manage"
  ON public.collections FOR ALL TO authenticated
  USING (public.has_permission('products.manage'))
  WITH CHECK (public.has_permission('products.manage'));

DROP POLICY IF EXISTS "collection_products_public_read" ON public.collection_products;
CREATE POLICY "collection_products_public_read"
  ON public.collection_products FOR SELECT TO anon, authenticated
  USING (
    public.has_permission('products.view')
    OR EXISTS (SELECT 1 FROM public.collections c WHERE c.id = collection_id AND c.is_active = true)
  );

DROP POLICY IF EXISTS "collection_products_admin_manage" ON public.collection_products;
CREATE POLICY "collection_products_admin_manage"
  ON public.collection_products FOR ALL TO authenticated
  USING (public.has_permission('products.manage'))
  WITH CHECK (public.has_permission('products.manage'));

-- Customer Self-Service: customers & addresses
DROP POLICY IF EXISTS "customers_insert_self" ON public.customers;
CREATE POLICY "customers_insert_self"
  ON public.customers FOR INSERT TO authenticated
  WITH CHECK (profile_id = auth.uid());

DROP POLICY IF EXISTS "customers_update_self" ON public.customers;
CREATE POLICY "customers_update_self"
  ON public.customers FOR UPDATE TO authenticated
  USING (profile_id = auth.uid() AND is_active = true)
  WITH CHECK (profile_id = auth.uid());

DROP POLICY IF EXISTS "customer_addresses_self_manage" ON public.customer_addresses;
CREATE POLICY "customer_addresses_self_manage"
  ON public.customer_addresses FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.customers c WHERE c.id = customer_id AND c.profile_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.customers c WHERE c.id = customer_id AND c.profile_id = auth.uid()));

-- Customer Order Status History read (own orders)
DROP POLICY IF EXISTS "order_status_history_customer_view" ON public.order_status_history;
CREATE POLICY "order_status_history_customer_view"
  ON public.order_status_history FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      JOIN public.customers c ON c.id = o.customer_id
      WHERE o.id = order_id AND c.profile_id = auth.uid()
    )
  );

-- Carts & Cart Items (own customer only)
DROP POLICY IF EXISTS "carts_self_manage" ON public.carts;
CREATE POLICY "carts_self_manage"
  ON public.carts FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.customers c WHERE c.id = customer_id AND c.profile_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.customers c WHERE c.id = customer_id AND c.profile_id = auth.uid()));

DROP POLICY IF EXISTS "cart_items_self_manage" ON public.cart_items;
CREATE POLICY "cart_items_self_manage"
  ON public.cart_items FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.carts ct
      JOIN public.customers c ON c.id = ct.customer_id
      WHERE ct.id = cart_id AND c.profile_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.carts ct
      JOIN public.customers c ON c.id = ct.customer_id
      WHERE ct.id = cart_id AND c.profile_id = auth.uid()
    )
  );

-- Wishlists (own customer only)
DROP POLICY IF EXISTS "wishlists_self_manage" ON public.wishlists;
CREATE POLICY "wishlists_self_manage"
  ON public.wishlists FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.customers c WHERE c.id = customer_id AND c.profile_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.customers c WHERE c.id = customer_id AND c.profile_id = auth.uid()));

-- Product Reviews
DROP POLICY IF EXISTS "product_reviews_public_read" ON public.product_reviews;
CREATE POLICY "product_reviews_public_read"
  ON public.product_reviews FOR SELECT TO anon, authenticated
  USING (
    is_approved = true
    OR public.has_permission('products.manage')
    OR EXISTS (SELECT 1 FROM public.customers c WHERE c.id = customer_id AND c.profile_id = auth.uid())
  );

DROP POLICY IF EXISTS "product_reviews_self_delete" ON public.product_reviews;
CREATE POLICY "product_reviews_self_delete"
  ON public.product_reviews FOR DELETE TO authenticated
  USING (
    public.has_permission('products.manage')
    OR EXISTS (SELECT 1 FROM public.customers c WHERE c.id = customer_id AND c.profile_id = auth.uid())
  );

DROP POLICY IF EXISTS "product_reviews_admin_update" ON public.product_reviews;
CREATE POLICY "product_reviews_admin_update"
  ON public.product_reviews FOR UPDATE TO authenticated
  USING (public.has_permission('products.manage'))
  WITH CHECK (public.has_permission('products.manage'));

-- Newsletter Subscribers
DROP POLICY IF EXISTS "newsletter_public_insert" ON public.newsletter_subscribers;
CREATE POLICY "newsletter_public_insert"
  ON public.newsletter_subscribers FOR INSERT TO anon, authenticated
  WITH CHECK (consent_given = true AND email ~* '^[^@]+@[^@]+\.[^@]+$');

DROP POLICY IF EXISTS "newsletter_admin_view" ON public.newsletter_subscribers;
CREATE POLICY "newsletter_admin_view"
  ON public.newsletter_subscribers FOR SELECT TO authenticated
  USING (public.has_permission('customers.view'));

-- Storage: Allow authenticated customers to upload/delete custom cake photos in their own folder
DROP POLICY IF EXISTS "storage_custom_cake_customer_insert" ON storage.objects;
CREATE POLICY "storage_custom_cake_customer_insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'custom-cake-uploads'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "storage_custom_cake_customer_delete" ON storage.objects;
CREATE POLICY "storage_custom_cake_customer_delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'custom-cake-uploads'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
