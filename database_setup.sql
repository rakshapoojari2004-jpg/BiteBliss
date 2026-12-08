-- ============================================================================
-- SECTION 1: HEADER AND EXECUTION NOTES
-- ============================================================================
-- Project      : Bite & Bliss — Luxury Bakery E-Commerce (Admin & Database)
-- File         : database_setup.sql
-- Target       : Supabase PostgreSQL 15+
-- Purpose      : Consolidated database schema, constraints, triggers, helper
--                functions, RLS policies, storage setup, baseline role/
--                permission seeds, and verification queries.
--
-- IMPORTANT EXECUTION NOTES:
-- 1. Designed for a CLEAN Supabase PostgreSQL database. Do NOT run blindly on
--    a database that already contains conflicting tables. No destructive DROP
--    statements are included.
-- 2. Execute this script manually in the Supabase Dashboard -> SQL Editor.
-- 3. Do NOT insert fake users into auth.users. Create your first admin user
--    through Supabase Dashboard -> Authentication -> Users -> Add user, then
--    run the commented First-Admin Bootstrap snippet at the end of Section 29.
-- 4. Dashboard-only steps (if restricted by project permissions):
--    - Configure Site URL & Redirect URLs in Authentication -> URL Configuration
--      for password reset links.
--    - Verify Storage buckets (`product-images`, `category-images`,
--      `brand-assets`, `banner-images`, `custom-cake-uploads`) if your project
--      restricts direct inserts to `storage.buckets`.
-- ============================================================================


-- ============================================================================
-- SECTION 2: EXTENSIONS AND PREREQUISITES
-- ============================================================================
CREATE EXTENSION IF NOT EXISTS pgcrypto;


-- ============================================================================
-- SECTION 3: CUSTOM TYPES AND LOOKUP DEFINITIONS
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'app_role') THEN
    CREATE TYPE public.app_role AS ENUM (
      'admin',
      'manager',
      'bakery_staff',
      'order_handler',
      'delivery_staff',
      'customer'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'discount_type') THEN
    CREATE TYPE public.discount_type AS ENUM (
      'percentage',
      'fixed_amount'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'stock_movement_type') THEN
    CREATE TYPE public.stock_movement_type AS ENUM (
      'initial',
      'restock',
      'sale',
      'reservation',
      'release',
      'adjustment',
      'wastage',
      'return'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'order_status') THEN
    CREATE TYPE public.order_status AS ENUM (
      'placed',
      'confirmed',
      'preparing',
      'ready',
      'out_for_delivery',
      'ready_for_pickup',
      'completed',
      'cancelled',
      'payment_pending',
      'payment_failed',
      'refund_pending',
      'refunded',
      'delivery_failed'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'fulfilment_type') THEN
    CREATE TYPE public.fulfilment_type AS ENUM (
      'delivery',
      'pickup'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_method_type') THEN
    CREATE TYPE public.payment_method_type AS ENUM (
      'razorpay',
      'cod',
      'manual_offline'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_status_type') THEN
    CREATE TYPE public.payment_status_type AS ENUM (
      'pending',
      'authorized',
      'paid',
      'failed',
      'refund_pending',
      'refunded',
      'cod_pending',
      'cod_collected'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'tax_component_type') THEN
    CREATE TYPE public.tax_component_type AS ENUM (
      'CGST',
      'SGST',
      'IGST',
      'NONE'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'customization_field_type') THEN
    CREATE TYPE public.customization_field_type AS ENUM (
      'select',
      'boolean',
      'text',
      'image_upload'
    );
  END IF;
END $$;


-- ============================================================================
-- SECTION 4: CORE PROFILE AND ROLE TABLES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  email TEXT UNIQUE,
  phone TEXT,
  avatar_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.roles (
  id SMALLSERIAL PRIMARY KEY,
  code public.app_role UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  is_staff_role BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_roles (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role_id SMALLINT NOT NULL REFERENCES public.roles(id) ON DELETE RESTRICT,
  assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, role_id)
);


-- ============================================================================
-- SECTION 5: PERMISSION TABLES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.permissions (
  id SMALLSERIAL PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  module TEXT NOT NULL,
  description TEXT
);

CREATE TABLE IF NOT EXISTS public.role_permissions (
  role_id SMALLINT NOT NULL REFERENCES public.roles(id) ON DELETE CASCADE,
  permission_id SMALLINT NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);


-- ============================================================================
-- SECTION 6: BRAND AND BUSINESS SETTINGS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.business_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  singleton_key TEXT UNIQUE NOT NULL DEFAULT 'default' CHECK (singleton_key = 'default'),
  store_name TEXT NOT NULL DEFAULT 'Bite & Bliss',
  brand_tagline TEXT DEFAULT 'Sweet Moments, Made Special',
  brand_description TEXT,
  logo_url TEXT,
  logo_storage_path TEXT,
  contact_email TEXT,
  contact_phone TEXT,
  business_address TEXT,
  city TEXT,
  state TEXT,
  postal_code TEXT,
  country TEXT NOT NULL DEFAULT 'India',
  currency_code TEXT NOT NULL DEFAULT 'INR',
  currency_symbol TEXT NOT NULL DEFAULT '₹',
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  social_links JSONB NOT NULL DEFAULT '{}'::jsonb,
  store_status TEXT NOT NULL DEFAULT 'open' CHECK (store_status IN ('open', 'maintenance', 'closed')),
  seo_title TEXT,
  seo_description TEXT,
  -- Tax/GST fields remain unconfigured until the business confirms registration
  is_gst_registered BOOLEAN NOT NULL DEFAULT false,
  gstin TEXT,
  legal_business_name TEXT,
  fssai_number TEXT,
  -- Fulfilment & Promotion configuration defaults
  pickup_enabled BOOLEAN NOT NULL DEFAULT false,
  pickup_address TEXT,
  pickup_instructions TEXT,
  default_cutoff_hours INTEGER NOT NULL DEFAULT 2 CHECK (default_cutoff_hours >= 0),
  coupons_stackable BOOLEAN NOT NULL DEFAULT false,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- ============================================================================
-- SECTION 7: PRODUCT CATEGORIES AND SUBCATEGORIES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id UUID REFERENCES public.categories(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  description TEXT,
  image_url TEXT,
  image_storage_path TEXT,
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_categories_no_self_parent CHECK (parent_id IS NULL OR parent_id <> id)
);


-- ============================================================================
-- SECTION 8: SUPPLIERS (INGREDIENT, PACKAGING & DECORATION SUPPLIERS)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  contact_person TEXT,
  phone TEXT,
  email TEXT,
  address TEXT,
  supplied_categories TEXT[] NOT NULL DEFAULT '{}'::text[],
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- ============================================================================
-- SECTION 9: PRODUCTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  subcategory_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  supplier_id UUID REFERENCES public.suppliers(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  sku TEXT UNIQUE,
  short_description TEXT,
  description TEXT,
  selling_price NUMERIC(12, 2) NOT NULL CHECK (selling_price >= 0),
  mrp NUMERIC(12, 2) CHECK (mrp IS NULL OR mrp >= 0),
  discount_type public.discount_type,
  discount_value NUMERIC(12, 2) CHECK (discount_value IS NULL OR discount_value >= 0),
  discount_start_at TIMESTAMPTZ,
  discount_end_at TIMESTAMPTZ,
  discount_active BOOLEAN NOT NULL DEFAULT false,
  -- Foreign key to tax_configurations added in Section 23 after table creation
  tax_configuration_id UUID,
  is_active BOOLEAN NOT NULL DEFAULT true,
  is_featured BOOLEAN NOT NULL DEFAULT false,
  is_bestseller BOOLEAN NOT NULL DEFAULT false,
  is_customizable BOOLEAN NOT NULL DEFAULT false,
  supports_eggless BOOLEAN NOT NULL DEFAULT false,
  supports_photo_cake BOOLEAN NOT NULL DEFAULT false,
  prep_time_hours INTEGER CHECK (prep_time_hours IS NULL OR prep_time_hours >= 0),
  ingredients TEXT,
  allergens TEXT,
  storage_instructions TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_products_mrp_gte_selling CHECK (mrp IS NULL OR mrp >= selling_price),
  CONSTRAINT chk_products_discount_pct_max CHECK (
    discount_type IS DISTINCT FROM 'percentage'
    OR discount_value IS NULL
    OR discount_value <= 100
  ),
  CONSTRAINT chk_products_discount_dates CHECK (
    discount_start_at IS NULL
    OR discount_end_at IS NULL
    OR discount_end_at >= discount_start_at
  )
);


-- ============================================================================
-- SECTION 10: PRODUCT IMAGES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.product_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL,
  image_url TEXT NOT NULL,
  alt_text TEXT NOT NULL DEFAULT '',
  display_order INTEGER NOT NULL DEFAULT 0,
  is_primary BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- ============================================================================
-- SECTION 11: PRODUCT VARIANTS AND CUSTOMIZATION OPTIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.product_variants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  sku TEXT UNIQUE,
  variant_name TEXT NOT NULL,
  weight_label TEXT,
  weight_grams INTEGER CHECK (weight_grams IS NULL OR weight_grams > 0),
  flavour TEXT,
  is_eggless BOOLEAN NOT NULL DEFAULT false,
  custom_attributes JSONB NOT NULL DEFAULT '{}'::jsonb,
  price_adjustment NUMERIC(12, 2) NOT NULL DEFAULT 0,
  selling_price_override NUMERIC(12, 2) CHECK (selling_price_override IS NULL OR selling_price_override >= 0),
  is_available BOOLEAN NOT NULL DEFAULT true,
  is_active BOOLEAN NOT NULL DEFAULT true,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.product_customization_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  option_key TEXT NOT NULL,
  option_label TEXT NOT NULL,
  field_type public.customization_field_type NOT NULL DEFAULT 'select',
  is_required BOOLEAN NOT NULL DEFAULT false,
  max_length INTEGER CHECK (max_length IS NULL OR max_length > 0),
  extra_price NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (extra_price >= 0),
  choices_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (product_id, option_key)
);


-- ============================================================================
-- SECTION 12: INVENTORY AND STOCK MOVEMENTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.inventory_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  variant_id UUID REFERENCES public.product_variants(id) ON DELETE CASCADE,
  track_inventory BOOLEAN NOT NULL DEFAULT true,
  stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  reserved_quantity INTEGER NOT NULL DEFAULT 0 CHECK (reserved_quantity >= 0),
  available_quantity INTEGER GENERATED ALWAYS AS (GREATEST(stock_quantity - reserved_quantity, 0)) STORED,
  low_stock_threshold INTEGER NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
  allow_backorder BOOLEAN NOT NULL DEFAULT false,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_inventory_product_variant UNIQUE NULLS NOT DISTINCT (product_id, variant_id)
);

CREATE TABLE IF NOT EXISTS public.inventory_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  inventory_item_id UUID NOT NULL REFERENCES public.inventory_items(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  variant_id UUID REFERENCES public.product_variants(id) ON DELETE SET NULL,
  movement_type public.stock_movement_type NOT NULL,
  quantity_delta INTEGER NOT NULL,
  previous_quantity INTEGER NOT NULL CHECK (previous_quantity >= 0),
  new_quantity INTEGER NOT NULL CHECK (new_quantity >= 0),
  reason TEXT NOT NULL CHECK (char_length(trim(reason)) > 0),
  -- Foreign key to orders added in Section 23 after orders table creation
  reference_order_id UUID,
  performed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- ============================================================================
-- SECTION 13: TAX CONFIGURATION (GST-READY WITHOUT INVENTED RATES)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.tax_configurations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT UNIQUE NOT NULL,
  description TEXT,
  tax_type TEXT NOT NULL DEFAULT 'none' CHECK (tax_type IN ('none', 'gst', 'other')),
  is_intra_state_default BOOLEAN NOT NULL DEFAULT true,
  effective_from DATE,
  effective_to DATE,
  is_active BOOLEAN NOT NULL DEFAULT false,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_tax_effective_dates CHECK (
    effective_from IS NULL OR effective_to IS NULL OR effective_to >= effective_from
  )
);

CREATE TABLE IF NOT EXISTS public.tax_components (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tax_configuration_id UUID NOT NULL REFERENCES public.tax_configurations(id) ON DELETE CASCADE,
  component_type public.tax_component_type NOT NULL,
  rate_percent NUMERIC(6, 3) NOT NULL DEFAULT 0 CHECK (rate_percent >= 0 AND rate_percent <= 100),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tax_configuration_id, component_type)
);


-- ============================================================================
-- SECTION 14: COUPONS AND PROMOTIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.coupons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL CHECK (code = upper(trim(code)) AND char_length(trim(code)) >= 2),
  description TEXT,
  discount_type public.discount_type NOT NULL,
  discount_value NUMERIC(12, 2) NOT NULL CHECK (discount_value > 0),
  min_order_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (min_order_amount >= 0),
  max_discount_amount NUMERIC(12, 2) CHECK (max_discount_amount IS NULL OR max_discount_amount >= 0),
  valid_from TIMESTAMPTZ NOT NULL,
  valid_until TIMESTAMPTZ NOT NULL,
  usage_limit INTEGER CHECK (usage_limit IS NULL OR usage_limit > 0),
  per_customer_limit INTEGER CHECK (per_customer_limit IS NULL OR per_customer_limit > 0),
  times_used INTEGER NOT NULL DEFAULT 0 CHECK (times_used >= 0),
  is_stackable BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_coupons_dates CHECK (valid_until >= valid_from),
  CONSTRAINT chk_coupons_pct_max CHECK (discount_type <> 'percentage' OR discount_value <= 100)
);


-- ============================================================================
-- SECTION 15: CUSTOMERS AND ADDRESSES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID UNIQUE REFERENCES public.profiles(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.customer_addresses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  label TEXT DEFAULT 'Home',
  recipient_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  address_line_1 TEXT NOT NULL,
  address_line_2 TEXT,
  landmark TEXT,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  postal_code TEXT NOT NULL,
  is_default BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- ============================================================================
-- SECTION 16: ORDERS AND ORDER ITEMS (WITH HISTORICAL SNAPSHOTS)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT UNIQUE NOT NULL,
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  customer_name_snapshot TEXT NOT NULL,
  customer_email_snapshot TEXT,
  customer_phone_snapshot TEXT,
  fulfilment_type public.fulfilment_type NOT NULL DEFAULT 'delivery',
  delivery_address_snapshot JSONB,
  -- Foreign keys to delivery_zones / delivery_slots added in Section 23
  delivery_zone_id UUID,
  delivery_slot_id UUID,
  scheduled_date DATE,
  coupon_id UUID REFERENCES public.coupons(id) ON DELETE SET NULL,
  coupon_code_snapshot TEXT,
  subtotal_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (subtotal_amount >= 0),
  discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  delivery_charge NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (delivery_charge >= 0),
  tax_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  currency_code TEXT NOT NULL DEFAULT 'INR',
  payment_method public.payment_method_type NOT NULL DEFAULT 'cod',
  payment_status public.payment_status_type NOT NULL DEFAULT 'pending',
  order_status public.order_status NOT NULL DEFAULT 'placed',
  customer_notes TEXT,
  admin_notes TEXT,
  assigned_staff_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  variant_id UUID REFERENCES public.product_variants(id) ON DELETE SET NULL,
  product_name_snapshot TEXT NOT NULL,
  sku_snapshot TEXT,
  variant_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  customization_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
  discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  tax_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  tax_components_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  line_total NUMERIC(12, 2) NOT NULL CHECK (line_total >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- ============================================================================
-- SECTION 17: ORDER STATUS HISTORY
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.order_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  from_status public.order_status,
  to_status public.order_status NOT NULL,
  note TEXT,
  changed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- ============================================================================
-- SECTION 18: INVOICE SNAPSHOT STRUCTURE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID UNIQUE NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  invoice_number TEXT UNIQUE NOT NULL,
  invoice_type TEXT NOT NULL DEFAULT 'order_receipt' CHECK (invoice_type IN ('order_receipt', 'tax_invoice')),
  seller_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  buyer_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  subtotal_amount NUMERIC(12, 2) NOT NULL CHECK (subtotal_amount >= 0),
  discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  delivery_charge NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (delivery_charge >= 0),
  tax_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  tax_breakdown_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_amount NUMERIC(12, 2) NOT NULL CHECK (total_amount >= 0),
  issued_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.invoice_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  order_item_id UUID REFERENCES public.order_items(id) ON DELETE SET NULL,
  description_snapshot TEXT NOT NULL,
  sku_snapshot TEXT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
  discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  tax_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  tax_breakdown_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  line_total NUMERIC(12, 2) NOT NULL CHECK (line_total >= 0)
);


-- ============================================================================
-- SECTION 19: DELIVERY ZONES AND SLOTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.delivery_zones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_name TEXT NOT NULL,
  city TEXT NOT NULL,
  postal_codes TEXT[] NOT NULL DEFAULT '{}'::text[],
  delivery_charge NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (delivery_charge >= 0),
  min_order_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (min_order_amount >= 0),
  free_delivery_above NUMERIC(12, 2) CHECK (free_delivery_above IS NULL OR free_delivery_above >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.delivery_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slot_label TEXT NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  max_orders INTEGER CHECK (max_orders IS NULL OR max_orders > 0),
  cutoff_hours_before INTEGER NOT NULL DEFAULT 2 CHECK (cutoff_hours_before >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_delivery_slot_times CHECK (end_time > start_time)
);


-- ============================================================================
-- SECTION 20: BANNERS AND CONTENT
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.banners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  short_description TEXT,
  image_url TEXT,
  image_storage_path TEXT,
  alt_text TEXT NOT NULL DEFAULT '',
  link_destination TEXT,
  start_at TIMESTAMPTZ,
  end_at TIMESTAMPTZ,
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_banners_dates CHECK (
    start_at IS NULL OR end_at IS NULL OR end_at >= start_at
  )
);


-- ============================================================================
-- SECTION 21: NOTIFICATIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  notification_type TEXT NOT NULL DEFAULT 'info',
  entity_type TEXT,
  entity_id UUID,
  is_read BOOLEAN NOT NULL DEFAULT false,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- ============================================================================
-- SECTION 22: ACTIVITY / AUDIT LOGS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  before_data JSONB,
  after_data JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- ============================================================================
-- SECTION 23: INDEXES AND CONSTRAINTS
-- ============================================================================
-- Deferred cross-section foreign keys
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_products_tax_configuration') THEN
    ALTER TABLE public.products
      ADD CONSTRAINT fk_products_tax_configuration
      FOREIGN KEY (tax_configuration_id)
      REFERENCES public.tax_configurations(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_inventory_movements_order') THEN
    ALTER TABLE public.inventory_movements
      ADD CONSTRAINT fk_inventory_movements_order
      FOREIGN KEY (reference_order_id)
      REFERENCES public.orders(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_orders_delivery_zone') THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT fk_orders_delivery_zone
      FOREIGN KEY (delivery_zone_id)
      REFERENCES public.delivery_zones(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_orders_delivery_slot') THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT fk_orders_delivery_slot
      FOREIGN KEY (delivery_slot_id)
      REFERENCES public.delivery_slots(id) ON DELETE SET NULL;
  END IF;
END $$;

-- Partial unique index: at most one primary image per product
CREATE UNIQUE INDEX IF NOT EXISTS uq_product_primary_image
  ON public.product_images (product_id)
  WHERE is_primary = true;

-- Query performance indexes
CREATE INDEX IF NOT EXISTS idx_user_roles_user_id ON public.user_roles (user_id);
CREATE INDEX IF NOT EXISTS idx_categories_parent_order ON public.categories (parent_id, display_order);
CREATE INDEX IF NOT EXISTS idx_products_category_active ON public.products (category_id, is_active);
CREATE INDEX IF NOT EXISTS idx_products_subcategory ON public.products (subcategory_id);
CREATE INDEX IF NOT EXISTS idx_product_images_product_order ON public.product_images (product_id, display_order);
CREATE INDEX IF NOT EXISTS idx_product_variants_product ON public.product_variants (product_id, display_order);
CREATE INDEX IF NOT EXISTS idx_inventory_items_stock ON public.inventory_items (stock_quantity, low_stock_threshold);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_item_time ON public.inventory_movements (inventory_item_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_coupons_active_dates ON public.coupons (is_active, valid_from, valid_until);
CREATE INDEX IF NOT EXISTS idx_customers_email_phone ON public.customers (email, phone);
CREATE INDEX IF NOT EXISTS idx_orders_status_created ON public.orders (order_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_customer_created ON public.orders (customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_scheduled_date ON public.orders (scheduled_date);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON public.order_items (order_id);
CREATE INDEX IF NOT EXISTS idx_order_status_history_order ON public.order_status_history (order_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_banners_active_order ON public.banners (is_active, display_order);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient_unread ON public.notifications (recipient_user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity_time ON public.audit_logs (entity_type, created_at DESC);


-- ============================================================================
-- SECTION 24: TIMESTAMP UPDATE FUNCTIONS AND TRIGGERS
-- ============================================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Automatically create a linked profile row whenever a new Supabase Auth user is created
-- Never assigns admin or staff privileges automatically.
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, phone)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', split_part(COALESCE(NEW.email, ''), '@', 1)),
    NEW.email,
    NEW.phone
  )
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

DO $$
DECLARE
  tbl TEXT;
  tbls TEXT[] := ARRAY[
    'profiles',
    'business_settings',
    'categories',
    'suppliers',
    'products',
    'product_variants',
    'product_customization_options',
    'inventory_items',
    'tax_configurations',
    'coupons',
    'customers',
    'customer_addresses',
    'orders',
    'delivery_zones',
    'delivery_slots',
    'banners'
  ];
BEGIN
  FOREACH tbl IN ARRAY tbls LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I', tbl, tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()',
      tbl, tbl
    );
  END LOOP;
END $$;


-- ============================================================================
-- SECTION 25: HELPER FUNCTIONS REQUIRED BY RLS AND ATOMIC ADMIN OPERATIONS
-- ============================================================================
CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.has_role(p_role TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.user_roles ur ON ur.user_id = p.id
    JOIN public.roles r ON r.id = ur.role_id
    WHERE p.id = auth.uid()
      AND p.is_active = true
      AND r.code::text = p_role
  );
$$;

CREATE OR REPLACE FUNCTION public.has_any_role(p_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.user_roles ur ON ur.user_id = p.id
    JOIN public.roles r ON r.id = ur.role_id
    WHERE p.id = auth.uid()
      AND p.is_active = true
      AND r.code::text = ANY(p_roles)
  );
$$;

CREATE OR REPLACE FUNCTION public.has_permission(p_permission TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.user_roles ur ON ur.user_id = p.id
    JOIN public.role_permissions rp ON rp.role_id = ur.role_id
    JOIN public.permissions perm ON perm.id = rp.permission_id
    WHERE p.id = auth.uid()
      AND p.is_active = true
      AND perm.code = p_permission
  );
$$;

-- Safe helper to fetch current logged-in user's roles and permissions
CREATE OR REPLACE FUNCTION public.get_my_access_profile()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_profile JSONB;
  v_roles JSONB;
  v_staff_roles JSONB;
  v_perms JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT to_jsonb(p.*)
  INTO v_profile
  FROM public.profiles p
  WHERE p.id = v_uid;

  SELECT COALESCE(jsonb_agg(DISTINCT r.code::text), '[]'::jsonb)
  INTO v_roles
  FROM public.user_roles ur
  JOIN public.roles r ON r.id = ur.role_id
  WHERE ur.user_id = v_uid;

  SELECT COALESCE(jsonb_agg(DISTINCT r.code::text), '[]'::jsonb)
  INTO v_staff_roles
  FROM public.user_roles ur
  JOIN public.roles r ON r.id = ur.role_id
  WHERE ur.user_id = v_uid
    AND r.is_staff_role = true
    AND r.code::text <> 'customer';

  SELECT COALESCE(jsonb_agg(DISTINCT perm.code), '[]'::jsonb)
  INTO v_perms
  FROM public.user_roles ur
  JOIN public.role_permissions rp ON rp.role_id = ur.role_id
  JOIN public.permissions perm ON perm.id = rp.permission_id
  WHERE ur.user_id = v_uid;

  RETURN jsonb_build_object(
    'profile', v_profile,
    'roles', v_roles,
    'staff_roles', v_staff_roles,
    'permissions', v_perms
  );
END;
$$;

-- Immutable audit logger RPC
CREATE OR REPLACE FUNCTION public.log_admin_action(
  p_action TEXT,
  p_entity_type TEXT,
  p_entity_id TEXT DEFAULT NULL,
  p_before JSONB DEFAULT NULL,
  p_after JSONB DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_log_id UUID;
BEGIN
  IF NOT public.has_any_role(ARRAY['admin', 'manager']) THEN
    RAISE EXCEPTION 'Unauthorized: admin or manager role required to log admin action';
  END IF;

  INSERT INTO public.audit_logs (
    actor_user_id,
    action,
    entity_type,
    entity_id,
    before_data,
    after_data
  )
  VALUES (
    auth.uid(),
    p_action,
    p_entity_type,
    p_entity_id,
    p_before,
    p_after
  )
  RETURNING id INTO v_log_id;

  RETURN v_log_id;
END;
$$;

-- Atomic inventory adjustment RPC (records movement + audit log, prevents negative stock)
CREATE OR REPLACE FUNCTION public.admin_adjust_inventory(
  p_inventory_item_id UUID,
  p_quantity_delta INTEGER,
  p_movement_type public.stock_movement_type,
  p_reason TEXT
)
RETURNS public.inventory_items
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item public.inventory_items;
  v_new_qty INTEGER;
  v_updated public.inventory_items;
BEGIN
  IF NOT public.has_permission('inventory.adjust') THEN
    RAISE EXCEPTION 'Forbidden: missing inventory.adjust permission';
  END IF;

  IF p_reason IS NULL OR char_length(trim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'Adjustment reason is required';
  END IF;

  SELECT * INTO v_item
  FROM public.inventory_items
  WHERE id = p_inventory_item_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Inventory item not found';
  END IF;

  v_new_qty := v_item.stock_quantity + p_quantity_delta;
  IF v_new_qty < 0 THEN
    RAISE EXCEPTION 'Insufficient stock: adjustment would result in negative stock (%)', v_new_qty;
  END IF;

  IF v_new_qty < v_item.reserved_quantity THEN
    RAISE EXCEPTION 'Stock quantity (%) cannot be lower than reserved quantity (%)', v_new_qty, v_item.reserved_quantity;
  END IF;

  UPDATE public.inventory_items
  SET stock_quantity = v_new_qty,
      updated_by = auth.uid()
  WHERE id = p_inventory_item_id
  RETURNING * INTO v_updated;

  INSERT INTO public.inventory_movements (
    inventory_item_id,
    product_id,
    variant_id,
    movement_type,
    quantity_delta,
    previous_quantity,
    new_quantity,
    reason,
    performed_by
  )
  VALUES (
    v_item.id,
    v_item.product_id,
    v_item.variant_id,
    p_movement_type,
    p_quantity_delta,
    v_item.stock_quantity,
    v_new_qty,
    trim(p_reason),
    auth.uid()
  );

  INSERT INTO public.audit_logs (
    actor_user_id, action, entity_type, entity_id, before_data, after_data
  )
  VALUES (
    auth.uid(),
    'inventory.adjusted',
    'inventory_items',
    v_item.id::text,
    jsonb_build_object('stock_quantity', v_item.stock_quantity),
    jsonb_build_object('stock_quantity', v_new_qty, 'delta', p_quantity_delta, 'reason', trim(p_reason))
  );

  RETURN v_updated;
END;
$$;

-- Atomic order status transition RPC
CREATE OR REPLACE FUNCTION public.admin_update_order_status(
  p_order_id UUID,
  p_new_status public.order_status,
  p_note TEXT DEFAULT NULL
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders;
  v_updated public.orders;
BEGIN
  IF NOT public.has_permission('orders.manage') THEN
    RAISE EXCEPTION 'Forbidden: missing orders.manage permission';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  IF v_order.order_status = p_new_status THEN
    RETURN v_order;
  END IF;

  UPDATE public.orders
  SET order_status = p_new_status
  WHERE id = p_order_id
  RETURNING * INTO v_updated;

  INSERT INTO public.order_status_history (
    order_id, from_status, to_status, note, changed_by
  )
  VALUES (
    p_order_id, v_order.order_status, p_new_status, p_note, auth.uid()
  );

  INSERT INTO public.audit_logs (
    actor_user_id, action, entity_type, entity_id, before_data, after_data
  )
  VALUES (
    auth.uid(),
    'order.status_updated',
    'orders',
    p_order_id::text,
    jsonb_build_object('order_status', v_order.order_status),
    jsonb_build_object('order_status', p_new_status, 'note', p_note)
  );

  RETURN v_updated;
END;
$$;

-- Admin-only staff role & activation management RPC
CREATE OR REPLACE FUNCTION public.admin_manage_staff_role(
  p_target_user_id UUID,
  p_role_code public.app_role,
  p_assign BOOLEAN,
  p_is_active BOOLEAN DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role_id SMALLINT;
  v_admin_count INTEGER;
  v_prev_active BOOLEAN;
BEGIN
  IF NOT public.has_permission('staff.manage') THEN
    RAISE EXCEPTION 'Forbidden: missing staff.manage permission';
  END IF;

  SELECT id INTO v_role_id
  FROM public.roles
  WHERE code = p_role_code;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid role code';
  END IF;

  SELECT is_active INTO v_prev_active
  FROM public.profiles
  WHERE id = p_target_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target profile not found';
  END IF;

  -- Prevent removing or deactivating the last active admin
  IF (p_role_code = 'admin' AND p_assign = false) OR (p_is_active = false) THEN
    SELECT count(DISTINCT ur.user_id) INTO v_admin_count
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    JOIN public.profiles p ON p.id = ur.user_id
    WHERE r.code = 'admin'
      AND p.is_active = true
      AND ur.user_id <> p_target_user_id;

    IF v_admin_count = 0 THEN
      IF EXISTS (
        SELECT 1 FROM public.user_roles ur
        JOIN public.roles r ON r.id = ur.role_id
        WHERE ur.user_id = p_target_user_id AND r.code = 'admin'
      ) THEN
        RAISE EXCEPTION 'Cannot deactivate or remove the last active Admin account';
      END IF;
    END IF;
  END IF;

  IF p_assign THEN
    INSERT INTO public.user_roles (user_id, role_id, assigned_by)
    VALUES (p_target_user_id, v_role_id, auth.uid())
    ON CONFLICT (user_id, role_id) DO NOTHING;
  ELSE
    DELETE FROM public.user_roles
    WHERE user_id = p_target_user_id AND role_id = v_role_id;
  END IF;

  IF p_is_active IS NOT NULL THEN
    UPDATE public.profiles
    SET is_active = p_is_active
    WHERE id = p_target_user_id;
  END IF;

  INSERT INTO public.audit_logs (
    actor_user_id, action, entity_type, entity_id, before_data, after_data
  )
  VALUES (
    auth.uid(),
    'staff.role_updated',
    'profiles',
    p_target_user_id::text,
    jsonb_build_object('is_active', v_prev_active),
    jsonb_build_object('role_code', p_role_code::text, 'assigned', p_assign, 'is_active', COALESCE(p_is_active, v_prev_active))
  );

  RETURN jsonb_build_object('ok', true);
END;
$$;

-- Atomic primary product image switcher
CREATE OR REPLACE FUNCTION public.admin_set_primary_product_image(
  p_product_id UUID,
  p_image_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_permission('products.manage') THEN
    RAISE EXCEPTION 'Forbidden: missing products.manage permission';
  END IF;

  UPDATE public.product_images
  SET is_primary = false
  WHERE product_id = p_product_id
    AND is_primary = true
    AND id <> p_image_id;

  UPDATE public.product_images
  SET is_primary = true
  WHERE id = p_image_id
    AND product_id = p_product_id;
END;
$$;


-- ============================================================================
-- SECTION 26: RLS ENABLEMENT
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_customization_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tax_configurations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tax_components ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.banners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;


-- ============================================================================
-- SECTION 27: RLS POLICIES (NON-RECURSIVE, LEAST-PRIVILEGE)
-- ============================================================================

-- 1) Profiles: user reads/edits own basic profile; staff.view / staff.manage for admin
CREATE POLICY "profiles_select_self_or_staff_admin"
  ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.has_permission('staff.view') OR public.has_permission('orders.view'));

CREATE POLICY "profiles_update_self"
  ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid() AND is_active = true)
  WITH CHECK (id = auth.uid() AND is_active = true);

CREATE POLICY "profiles_admin_manage"
  ON public.profiles FOR ALL TO authenticated
  USING (public.has_permission('staff.manage'))
  WITH CHECK (public.has_permission('staff.manage'));

-- 2) Roles, User Roles, Permissions, Role Permissions (never self-assigned)
CREATE POLICY "roles_select_authenticated"
  ON public.roles FOR SELECT TO authenticated
  USING (public.is_active_user());

CREATE POLICY "permissions_select_staff_admin"
  ON public.permissions FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['admin', 'manager']));

CREATE POLICY "role_permissions_select_staff_admin"
  ON public.role_permissions FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['admin', 'manager']));

CREATE POLICY "role_permissions_admin_manage"
  ON public.role_permissions FOR ALL TO authenticated
  USING (public.has_role('admin'))
  WITH CHECK (public.has_role('admin'));

CREATE POLICY "user_roles_select_own_or_admin"
  ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_permission('staff.view'));

CREATE POLICY "user_roles_admin_manage"
  ON public.user_roles FOR ALL TO authenticated
  USING (public.has_permission('staff.manage'))
  WITH CHECK (public.has_permission('staff.manage'));

-- 3) Business Settings
CREATE POLICY "business_settings_view"
  ON public.business_settings FOR SELECT TO authenticated
  USING (public.has_permission('settings.view') OR public.has_permission('dashboard.view'));

CREATE POLICY "business_settings_manage"
  ON public.business_settings FOR ALL TO authenticated
  USING (public.has_permission('settings.manage'))
  WITH CHECK (public.has_permission('settings.manage'));

-- 4) Categories
CREATE POLICY "categories_view_active_or_admin"
  ON public.categories FOR SELECT TO authenticated
  USING (is_active = true OR public.has_permission('categories.view'));

CREATE POLICY "categories_manage"
  ON public.categories FOR ALL TO authenticated
  USING (public.has_permission('categories.manage'))
  WITH CHECK (public.has_permission('categories.manage'));

-- 5) Suppliers (admin/manager only — never public)
CREATE POLICY "suppliers_view"
  ON public.suppliers FOR SELECT TO authenticated
  USING (public.has_permission('suppliers.view'));

CREATE POLICY "suppliers_manage"
  ON public.suppliers FOR ALL TO authenticated
  USING (public.has_permission('suppliers.manage'))
  WITH CHECK (public.has_permission('suppliers.manage'));

-- 6) Products, Product Images, Variants, Customization Options
CREATE POLICY "products_view"
  ON public.products FOR SELECT TO authenticated
  USING (is_active = true OR public.has_permission('products.view'));

CREATE POLICY "products_manage"
  ON public.products FOR ALL TO authenticated
  USING (public.has_permission('products.manage'))
  WITH CHECK (public.has_permission('products.manage'));

CREATE POLICY "product_images_view"
  ON public.product_images FOR SELECT TO authenticated
  USING (
    public.has_permission('products.view')
    OR EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id AND p.is_active = true)
  );

CREATE POLICY "product_images_manage"
  ON public.product_images FOR ALL TO authenticated
  USING (public.has_permission('products.manage'))
  WITH CHECK (public.has_permission('products.manage'));

CREATE POLICY "product_variants_view"
  ON public.product_variants FOR SELECT TO authenticated
  USING (public.has_permission('products.view') OR is_active = true);

CREATE POLICY "product_variants_manage"
  ON public.product_variants FOR ALL TO authenticated
  USING (public.has_permission('products.manage'))
  WITH CHECK (public.has_permission('products.manage'));

CREATE POLICY "product_customization_options_view"
  ON public.product_customization_options FOR SELECT TO authenticated
  USING (public.has_permission('products.view') OR is_active = true);

CREATE POLICY "product_customization_options_manage"
  ON public.product_customization_options FOR ALL TO authenticated
  USING (public.has_permission('products.manage'))
  WITH CHECK (public.has_permission('products.manage'));

-- 7) Inventory Items & Movements (Movements append-only; no UPDATE/DELETE via client)
CREATE POLICY "inventory_items_view"
  ON public.inventory_items FOR SELECT TO authenticated
  USING (public.has_permission('inventory.view'));

CREATE POLICY "inventory_items_manage"
  ON public.inventory_items FOR ALL TO authenticated
  USING (public.has_permission('inventory.adjust'))
  WITH CHECK (public.has_permission('inventory.adjust'));

CREATE POLICY "inventory_movements_view"
  ON public.inventory_movements FOR SELECT TO authenticated
  USING (public.has_permission('inventory.view'));

CREATE POLICY "inventory_movements_insert"
  ON public.inventory_movements FOR INSERT TO authenticated
  WITH CHECK (public.has_permission('inventory.adjust'));

-- 8) Tax Configurations & Components
CREATE POLICY "tax_configurations_view"
  ON public.tax_configurations FOR SELECT TO authenticated
  USING (public.has_permission('settings.view') OR public.has_permission('products.view'));

CREATE POLICY "tax_configurations_manage"
  ON public.tax_configurations FOR ALL TO authenticated
  USING (public.has_permission('settings.manage'))
  WITH CHECK (public.has_permission('settings.manage'));

CREATE POLICY "tax_components_view"
  ON public.tax_components FOR SELECT TO authenticated
  USING (public.has_permission('settings.view') OR public.has_permission('products.view'));

CREATE POLICY "tax_components_manage"
  ON public.tax_components FOR ALL TO authenticated
  USING (public.has_permission('settings.manage'))
  WITH CHECK (public.has_permission('settings.manage'));

-- 9) Coupons
CREATE POLICY "coupons_view"
  ON public.coupons FOR SELECT TO authenticated
  USING (public.has_permission('coupons.view'));

CREATE POLICY "coupons_manage"
  ON public.coupons FOR ALL TO authenticated
  USING (public.has_permission('coupons.manage'))
  WITH CHECK (public.has_permission('coupons.manage'));

-- 10) Customers & Addresses
CREATE POLICY "customers_view"
  ON public.customers FOR SELECT TO authenticated
  USING (profile_id = auth.uid() OR public.has_permission('customers.view'));

CREATE POLICY "customers_manage"
  ON public.customers FOR ALL TO authenticated
  USING (public.has_permission('customers.manage'))
  WITH CHECK (public.has_permission('customers.manage'));

CREATE POLICY "customer_addresses_view"
  ON public.customer_addresses FOR SELECT TO authenticated
  USING (
    public.has_permission('customers.view')
    OR EXISTS (SELECT 1 FROM public.customers c WHERE c.id = customer_id AND c.profile_id = auth.uid())
  );

CREATE POLICY "customer_addresses_manage"
  ON public.customer_addresses FOR ALL TO authenticated
  USING (public.has_permission('customers.manage'))
  WITH CHECK (public.has_permission('customers.manage'));

-- 11) Orders, Order Items, Order Status History, Invoices
CREATE POLICY "orders_view"
  ON public.orders FOR SELECT TO authenticated
  USING (
    public.has_permission('orders.view')
    OR (public.has_role('delivery_staff') AND assigned_staff_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.customers c WHERE c.id = customer_id AND c.profile_id = auth.uid())
  );

CREATE POLICY "orders_manage"
  ON public.orders FOR ALL TO authenticated
  USING (public.has_permission('orders.manage'))
  WITH CHECK (public.has_permission('orders.manage'));

CREATE POLICY "order_items_view"
  ON public.order_items FOR SELECT TO authenticated
  USING (
    public.has_permission('orders.view')
    OR EXISTS (
      SELECT 1 FROM public.orders o
      LEFT JOIN public.customers c ON c.id = o.customer_id
      WHERE o.id = order_id
        AND (c.profile_id = auth.uid() OR (public.has_role('delivery_staff') AND o.assigned_staff_id = auth.uid()))
    )
  );

CREATE POLICY "order_items_manage"
  ON public.order_items FOR ALL TO authenticated
  USING (public.has_permission('orders.manage'))
  WITH CHECK (public.has_permission('orders.manage'));

CREATE POLICY "order_status_history_view"
  ON public.order_status_history FOR SELECT TO authenticated
  USING (public.has_permission('orders.view'));

CREATE POLICY "order_status_history_insert"
  ON public.order_status_history FOR INSERT TO authenticated
  WITH CHECK (public.has_permission('orders.manage'));

CREATE POLICY "invoices_view"
  ON public.invoices FOR SELECT TO authenticated
  USING (
    public.has_permission('orders.view')
    OR EXISTS (
      SELECT 1 FROM public.orders o
      JOIN public.customers c ON c.id = o.customer_id
      WHERE o.id = order_id AND c.profile_id = auth.uid()
    )
  );

CREATE POLICY "invoices_manage"
  ON public.invoices FOR ALL TO authenticated
  USING (public.has_permission('orders.manage'))
  WITH CHECK (public.has_permission('orders.manage'));

CREATE POLICY "invoice_items_view"
  ON public.invoice_items FOR SELECT TO authenticated
  USING (
    public.has_permission('orders.view')
    OR EXISTS (
      SELECT 1 FROM public.invoices inv
      JOIN public.orders o ON o.id = inv.order_id
      JOIN public.customers c ON c.id = o.customer_id
      WHERE inv.id = invoice_id AND c.profile_id = auth.uid()
    )
  );

CREATE POLICY "invoice_items_manage"
  ON public.invoice_items FOR ALL TO authenticated
  USING (public.has_permission('orders.manage'))
  WITH CHECK (public.has_permission('orders.manage'));

-- 12) Delivery Zones & Slots
CREATE POLICY "delivery_zones_view"
  ON public.delivery_zones FOR SELECT TO authenticated
  USING (public.has_permission('delivery.view'));

CREATE POLICY "delivery_zones_manage"
  ON public.delivery_zones FOR ALL TO authenticated
  USING (public.has_permission('delivery.manage'))
  WITH CHECK (public.has_permission('delivery.manage'));

CREATE POLICY "delivery_slots_view"
  ON public.delivery_slots FOR SELECT TO authenticated
  USING (public.has_permission('delivery.view'));

CREATE POLICY "delivery_slots_manage"
  ON public.delivery_slots FOR ALL TO authenticated
  USING (public.has_permission('delivery.manage'))
  WITH CHECK (public.has_permission('delivery.manage'));

-- 13) Banners
CREATE POLICY "banners_view"
  ON public.banners FOR SELECT TO authenticated
  USING (public.has_permission('banners.view'));

CREATE POLICY "banners_manage"
  ON public.banners FOR ALL TO authenticated
  USING (public.has_permission('banners.manage'))
  WITH CHECK (public.has_permission('banners.manage'));

-- 14) Notifications
CREATE POLICY "notifications_view"
  ON public.notifications FOR SELECT TO authenticated
  USING (recipient_user_id = auth.uid() OR (recipient_user_id IS NULL AND public.has_permission('notifications.view')));

CREATE POLICY "notifications_update_read"
  ON public.notifications FOR UPDATE TO authenticated
  USING (recipient_user_id = auth.uid() OR public.has_permission('notifications.manage'))
  WITH CHECK (recipient_user_id = auth.uid() OR public.has_permission('notifications.manage'));

CREATE POLICY "notifications_insert_manage"
  ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (public.has_permission('notifications.manage'));

-- 15) Audit Logs (Strictly Read-Only for Admin; NO UPDATE/DELETE for clients)
CREATE POLICY "audit_logs_view_admin"
  ON public.audit_logs FOR SELECT TO authenticated
  USING (public.has_permission('audit_logs.view'));


-- ============================================================================
-- SECTION 28: STORAGE BUCKET PREPARATION AND STORAGE POLICIES
-- ============================================================================
-- Create buckets with 5 MB limit and safe image MIME types.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('product-images', 'product-images', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('category-images', 'category-images', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('brand-assets', 'brand-assets', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']),
  ('banner-images', 'banner-images', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('custom-cake-uploads', 'custom-cake-uploads', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
  SET public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Public read on public display buckets
CREATE POLICY "storage_public_display_read"
  ON storage.objects FOR SELECT TO public
  USING (bucket_id IN ('product-images', 'category-images', 'brand-assets', 'banner-images'));

-- Admin/Manager write/update/delete on product, category, banner buckets
CREATE POLICY "storage_catalog_media_write"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    (bucket_id IN ('product-images') AND public.has_permission('products.manage'))
    OR (bucket_id IN ('category-images') AND public.has_permission('categories.manage'))
    OR (bucket_id IN ('banner-images') AND public.has_permission('banners.manage'))
    OR (bucket_id IN ('brand-assets') AND public.has_permission('settings.manage'))
  );

CREATE POLICY "storage_catalog_media_update"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    (bucket_id IN ('product-images') AND public.has_permission('products.manage'))
    OR (bucket_id IN ('category-images') AND public.has_permission('categories.manage'))
    OR (bucket_id IN ('banner-images') AND public.has_permission('banners.manage'))
    OR (bucket_id IN ('brand-assets') AND public.has_permission('settings.manage'))
  );

CREATE POLICY "storage_catalog_media_delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    (bucket_id IN ('product-images') AND public.has_permission('products.manage'))
    OR (bucket_id IN ('category-images') AND public.has_permission('categories.manage'))
    OR (bucket_id IN ('banner-images') AND public.has_permission('banners.manage'))
    OR (bucket_id IN ('brand-assets') AND public.has_permission('settings.manage'))
  );

-- Private custom-cake-uploads read restricted to Admin/Manager/Order roles or uploader folder
CREATE POLICY "storage_custom_cake_admin_read"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'custom-cake-uploads'
    AND (public.has_permission('orders.view') OR (storage.foldername(name))[1] = auth.uid()::text)
  );


-- ============================================================================
-- SECTION 29: ESSENTIAL SEED / CONFIGURATION RECORDS
-- ============================================================================
-- Roles
INSERT INTO public.roles (code, name, description, is_staff_role) VALUES
  ('admin', 'Administrator', 'Full system, staff, settings, tax and audit access', true),
  ('manager', 'Manager', 'Operational management of catalogue, inventory, suppliers and orders', true),
  ('bakery_staff', 'Bakery Staff', 'Preparation queue access (staff panel phase)', true),
  ('order_handler', 'Order Handler', 'Order verification and processing (staff panel phase)', true),
  ('delivery_staff', 'Delivery Staff', 'Assigned deliveries and completion updates (staff panel phase)', true),
  ('customer', 'Customer', 'Storefront shopper account (customer phase)', false)
ON CONFLICT (code) DO NOTHING;

-- Explicit Permissions
INSERT INTO public.permissions (code, module, description) VALUES
  ('dashboard.view', 'dashboard', 'View admin dashboard metrics'),
  ('products.view', 'products', 'View products, images, variants and customizations'),
  ('products.manage', 'products', 'Create, update, deactivate products and images'),
  ('categories.view', 'categories', 'View categories and subcategories'),
  ('categories.manage', 'categories', 'Create, update, deactivate categories'),
  ('suppliers.view', 'suppliers', 'View bakery suppliers'),
  ('suppliers.manage', 'suppliers', 'Create, update, deactivate bakery suppliers'),
  ('inventory.view', 'inventory', 'View stock levels and movement history'),
  ('inventory.adjust', 'inventory', 'Adjust stock quantities with movement reason'),
  ('orders.view', 'orders', 'View orders and order status history'),
  ('orders.manage', 'orders', 'Update order status and admin notes'),
  ('customers.view', 'customers', 'View customer profiles and saved addresses'),
  ('customers.manage', 'customers', 'Manage customer account status and notes'),
  ('coupons.view', 'coupons', 'View coupons and promotions'),
  ('coupons.manage', 'coupons', 'Create, edit and deactivate coupons'),
  ('banners.view', 'banners', 'View promotional banners'),
  ('banners.manage', 'banners', 'Create, edit and deactivate promotional banners'),
  ('delivery.view', 'delivery', 'View delivery zones and delivery slots'),
  ('delivery.manage', 'delivery', 'Configure delivery zones, charges and slots'),
  ('settings.view', 'settings', 'View business, brand and tax settings'),
  ('settings.manage', 'settings', 'Update business, brand and tax settings'),
  ('staff.view', 'staff', 'View staff profiles and assigned roles'),
  ('staff.manage', 'staff', 'Assign staff roles and activate/deactivate accounts'),
  ('audit_logs.view', 'audit_logs', 'View immutable administrative activity logs'),
  ('notifications.view', 'notifications', 'View admin notifications'),
  ('notifications.manage', 'notifications', 'Create and mark notifications as read')
ON CONFLICT (code) DO NOTHING;

-- Grant ALL permissions to Admin
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
CROSS JOIN public.permissions p
WHERE r.code = 'admin'
ON CONFLICT DO NOTHING;

-- Grant operational permissions to Manager (excludes staff.manage, settings.manage, audit_logs.view)
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON p.code IN (
  'dashboard.view',
  'products.view', 'products.manage',
  'categories.view', 'categories.manage',
  'suppliers.view', 'suppliers.manage',
  'inventory.view', 'inventory.adjust',
  'orders.view', 'orders.manage',
  'customers.view',
  'coupons.view',
  'banners.view',
  'delivery.view',
  'settings.view',
  'notifications.view', 'notifications.manage'
)
WHERE r.code = 'manager'
ON CONFLICT DO NOTHING;

-- Default single-brand settings record (no invented legal/GST/contact values)
INSERT INTO public.business_settings (
  singleton_key,
  store_name,
  brand_tagline,
  country,
  currency_code,
  currency_symbol,
  timezone,
  store_status,
  is_gst_registered,
  pickup_enabled,
  coupons_stackable
)
VALUES (
  'default',
  'Bite & Bliss',
  'Sweet Moments, Made Special',
  'India',
  'INR',
  '₹',
  'Asia/Kolkata',
  'open',
  false,
  false,
  false
)
ON CONFLICT (singleton_key) DO NOTHING;

-- ----------------------------------------------------------------------------
-- FIRST-ADMIN BOOTSTRAP PROCEDURE (MANUAL STEP AFTER CREATING AUTH USER):
-- 1. Create the admin account in Supabase Dashboard -> Authentication -> Users.
-- 2. Replace 'REPLACE_WITH_ADMIN_EMAIL@example.com' below and run once:
--
-- INSERT INTO public.user_roles (user_id, role_id)
-- SELECT p.id, r.id
-- FROM public.profiles p
-- CROSS JOIN public.roles r
-- WHERE p.email = 'REPLACE_WITH_ADMIN_EMAIL@example.com'
--   AND r.code = 'admin'
-- ON CONFLICT DO NOTHING;
-- ----------------------------------------------------------------------------


-- ============================================================================
-- SECTION 30: VERIFICATION QUERIES (NON-DESTRUCTIVE CHECKS)
-- ============================================================================
-- Verify all expected public tables exist and have RLS enabled:
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;

-- Verify roles and permission counts:
SELECT r.code AS role_code, count(rp.permission_id) AS permission_count
FROM public.roles r
LEFT JOIN public.role_permissions rp ON rp.role_id = r.id
GROUP BY r.code
ORDER BY r.code;

-- Verify default business_settings row:
SELECT store_name, currency_code, currency_symbol, is_gst_registered, store_status
FROM public.business_settings;

-- Verify storage buckets:
SELECT id, name, public, file_size_limit
FROM storage.buckets
WHERE id IN ('product-images', 'category-images', 'brand-assets', 'banner-images', 'custom-cake-uploads')
ORDER BY id;
