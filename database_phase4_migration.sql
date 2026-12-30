-- ============================================================================
-- Bite & Bliss — Phase 4 Migration: Razorpay Payments, Webhooks, GST, Invoices,
--               Shipping Rules & Production Settings
-- File         : database_phase4_migration.sql
-- Target       : Supabase PostgreSQL 15+ (extends setup + Phase 2 + Phase 3)
-- Safety       : Purely additive & idempotent. Preserves all existing data.
-- ============================================================================

-- ============================================================================
-- SECTION 1: ENUM EXTENSIONS
-- ============================================================================
ALTER TYPE public.payment_status_type ADD VALUE IF NOT EXISTS 'partially_refunded';
ALTER TYPE public.payment_status_type ADD VALUE IF NOT EXISTS 'cancelled';


-- ============================================================================
-- SECTION 2: ADDITIVE SETTINGS, TAX, ORDER & INVOICE COLUMNS
-- ============================================================================
DO $$
BEGIN
  -- business_settings extensions (non-secret operational & public gateway settings ONLY)
  -- NEVER store RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET, or email secrets here.
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'business_settings' AND column_name = 'registered_state') THEN
    ALTER TABLE public.business_settings ADD COLUMN registered_state TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'business_settings' AND column_name = 'delivery_enabled') THEN
    ALTER TABLE public.business_settings ADD COLUMN delivery_enabled BOOLEAN NOT NULL DEFAULT true;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'business_settings' AND column_name = 'default_delivery_charge') THEN
    ALTER TABLE public.business_settings ADD COLUMN default_delivery_charge NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (default_delivery_charge >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'business_settings' AND column_name = 'free_delivery_threshold') THEN
    ALTER TABLE public.business_settings ADD COLUMN free_delivery_threshold NUMERIC(12, 2) CHECK (free_delivery_threshold IS NULL OR free_delivery_threshold >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'business_settings' AND column_name = 'shipping_taxable') THEN
    ALTER TABLE public.business_settings ADD COLUMN shipping_taxable BOOLEAN NOT NULL DEFAULT false;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'business_settings' AND column_name = 'shipping_tax_configuration_id') THEN
    ALTER TABLE public.business_settings ADD COLUMN shipping_tax_configuration_id UUID REFERENCES public.tax_configurations(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'business_settings' AND column_name = 'cod_enabled') THEN
    ALTER TABLE public.business_settings ADD COLUMN cod_enabled BOOLEAN NOT NULL DEFAULT true;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'business_settings' AND column_name = 'razorpay_enabled') THEN
    ALTER TABLE public.business_settings ADD COLUMN razorpay_enabled BOOLEAN NOT NULL DEFAULT true;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'business_settings' AND column_name = 'razorpay_mode') THEN
    ALTER TABLE public.business_settings ADD COLUMN razorpay_mode TEXT NOT NULL DEFAULT 'live' CHECK (razorpay_mode IN ('test', 'live'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'business_settings' AND column_name = 'razorpay_key_id') THEN
    ALTER TABLE public.business_settings ADD COLUMN razorpay_key_id TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'business_settings' AND column_name = 'razorpay_methods_json') THEN
    ALTER TABLE public.business_settings ADD COLUMN razorpay_methods_json JSONB NOT NULL DEFAULT '{"upi":true,"card":true,"netbanking":true,"wallet":false}'::jsonb;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'business_settings' AND column_name = 'invoice_enabled') THEN
    ALTER TABLE public.business_settings ADD COLUMN invoice_enabled BOOLEAN NOT NULL DEFAULT true;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'business_settings' AND column_name = 'invoice_prefix') THEN
    ALTER TABLE public.business_settings ADD COLUMN invoice_prefix TEXT NOT NULL DEFAULT 'BB-INV';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'business_settings' AND column_name = 'invoice_auto_generate_on_paid') THEN
    ALTER TABLE public.business_settings ADD COLUMN invoice_auto_generate_on_paid BOOLEAN NOT NULL DEFAULT true;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'business_settings' AND column_name = 'invoice_terms') THEN
    ALTER TABLE public.business_settings ADD COLUMN invoice_terms TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'business_settings' AND column_name = 'email_notifications_enabled') THEN
    ALTER TABLE public.business_settings ADD COLUMN email_notifications_enabled BOOLEAN NOT NULL DEFAULT false;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'business_settings' AND column_name = 'email_sender_name') THEN
    ALTER TABLE public.business_settings ADD COLUMN email_sender_name TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'business_settings' AND column_name = 'email_sender_address') THEN
    ALTER TABLE public.business_settings ADD COLUMN email_sender_address TEXT;
  END IF;

  -- products HSN code
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'hsn_code') THEN
    ALTER TABLE public.products ADD COLUMN hsn_code TEXT;
  END IF;

  -- tax_configurations inclusive/exclusive & rate_percent
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'tax_configurations' AND column_name = 'pricing_mode') THEN
    ALTER TABLE public.tax_configurations ADD COLUMN pricing_mode TEXT NOT NULL DEFAULT 'exclusive' CHECK (pricing_mode IN ('exclusive', 'inclusive'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'tax_configurations' AND column_name = 'rate_percent') THEN
    ALTER TABLE public.tax_configurations ADD COLUMN rate_percent NUMERIC(6, 3) NOT NULL DEFAULT 0 CHECK (rate_percent >= 0 AND rate_percent <= 100);
  END IF;

  -- orders additive snapshot & shipping fields
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'shipping_tax_amount') THEN
    ALTER TABLE public.orders ADD COLUMN shipping_tax_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (shipping_tax_amount >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'pricing_mode_snapshot') THEN
    ALTER TABLE public.orders ADD COLUMN pricing_mode_snapshot TEXT NOT NULL DEFAULT 'exclusive';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'seller_state_snapshot') THEN
    ALTER TABLE public.orders ADD COLUMN seller_state_snapshot TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'buyer_state_snapshot') THEN
    ALTER TABLE public.orders ADD COLUMN buyer_state_snapshot TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'tax_supply_type') THEN
    ALTER TABLE public.orders ADD COLUMN tax_supply_type TEXT NOT NULL DEFAULT 'none' CHECK (tax_supply_type IN ('none', 'intra_state', 'inter_state'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'shipment_reference') THEN
    ALTER TABLE public.orders ADD COLUMN shipment_reference TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'tracking_url') THEN
    ALTER TABLE public.orders ADD COLUMN tracking_url TEXT;
  END IF;

  -- order_items HSN & taxable value snapshot
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'order_items' AND column_name = 'hsn_code_snapshot') THEN
    ALTER TABLE public.order_items ADD COLUMN hsn_code_snapshot TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'order_items' AND column_name = 'taxable_value') THEN
    ALTER TABLE public.order_items ADD COLUMN taxable_value NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (taxable_value >= 0);
  END IF;

  -- invoices & invoice_items snapshot extensions
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'invoices' AND column_name = 'payment_method_snapshot') THEN
    ALTER TABLE public.invoices ADD COLUMN payment_method_snapshot TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'invoices' AND column_name = 'payment_reference_snapshot') THEN
    ALTER TABLE public.invoices ADD COLUMN payment_reference_snapshot TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'invoices' AND column_name = 'payment_status_snapshot') THEN
    ALTER TABLE public.invoices ADD COLUMN payment_status_snapshot TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'invoices' AND column_name = 'seller_gstin_snapshot') THEN
    ALTER TABLE public.invoices ADD COLUMN seller_gstin_snapshot TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'invoices' AND column_name = 'supply_type') THEN
    ALTER TABLE public.invoices ADD COLUMN supply_type TEXT NOT NULL DEFAULT 'none';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'invoices' AND column_name = 'shipping_tax_amount') THEN
    ALTER TABLE public.invoices ADD COLUMN shipping_tax_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (shipping_tax_amount >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'invoices' AND column_name = 'notes') THEN
    ALTER TABLE public.invoices ADD COLUMN notes TEXT;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'invoice_items' AND column_name = 'hsn_code_snapshot') THEN
    ALTER TABLE public.invoice_items ADD COLUMN hsn_code_snapshot TEXT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'invoice_items' AND column_name = 'taxable_value') THEN
    ALTER TABLE public.invoice_items ADD COLUMN taxable_value NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (taxable_value >= 0);
  END IF;
END $$;


-- ============================================================================
-- SECTION 3: PAYMENT RECORDS, ATTEMPTS, REFUNDS & WEBHOOK EVENTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  provider TEXT NOT NULL DEFAULT 'razorpay' CHECK (provider IN ('razorpay', 'cod', 'manual_offline')),
  method TEXT,
  razorpay_order_id TEXT UNIQUE,
  razorpay_payment_id TEXT UNIQUE,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  status public.payment_status_type NOT NULL DEFAULT 'pending',
  verification_status TEXT NOT NULL DEFAULT 'unverified' CHECK (verification_status IN ('unverified', 'verified', 'failed')),
  refunded_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (refunded_amount >= 0),
  refund_status TEXT NOT NULL DEFAULT 'none' CHECK (refund_status IN ('none', 'pending', 'partial', 'full', 'failed')),
  failure_reason TEXT,
  captured_at TIMESTAMPTZ,
  reconciled_at TIMESTAMPTZ,
  confirmation_email_sent_at TIMESTAMPTZ,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'payments' AND column_name = 'confirmation_email_sent_at') THEN
    ALTER TABLE public.payments ADD COLUMN confirmation_email_sent_at TIMESTAMPTZ;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.payment_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id UUID NOT NULL REFERENCES public.payments(id) ON DELETE CASCADE,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  attempt_number INTEGER NOT NULL DEFAULT 1 CHECK (attempt_number > 0),
  provider TEXT NOT NULL DEFAULT 'razorpay',
  razorpay_order_id TEXT NOT NULL,
  razorpay_payment_id TEXT,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  status TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'pending', 'authorized', 'captured', 'failed', 'cancelled')),
  error_code TEXT,
  error_description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.payment_refunds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id UUID NOT NULL REFERENCES public.payments(id) ON DELETE CASCADE,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  razorpay_refund_id TEXT UNIQUE,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processed', 'failed')),
  reason TEXT,
  initiated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.payment_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id TEXT UNIQUE NOT NULL,
  event_type TEXT NOT NULL,
  razorpay_order_id TEXT,
  razorpay_payment_id TEXT,
  signature_verified BOOLEAN NOT NULL DEFAULT false,
  processing_status TEXT NOT NULL DEFAULT 'received' CHECK (processing_status IN ('received', 'processed', 'ignored', 'failed')),
  error_message TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payments_order_id ON public.payments (order_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payments_customer_id ON public.payments (customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payments_status ON public.payments (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_attempts_order ON public.payment_attempts (order_id, attempt_number DESC);
CREATE INDEX IF NOT EXISTS idx_payment_refunds_payment ON public.payment_refunds (payment_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_webhook_events_type_status ON public.payment_webhook_events (event_type, processing_status, created_at DESC);

DROP TRIGGER IF EXISTS trg_payments_updated_at ON public.payments;
CREATE TRIGGER trg_payments_updated_at
  BEFORE UPDATE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_payment_attempts_updated_at ON public.payment_attempts;
CREATE TRIGGER trg_payment_attempts_updated_at
  BEFORE UPDATE ON public.payment_attempts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();


-- ============================================================================
-- SECTION 4: ROW-LEVEL SECURITY FOR PAYMENT & WEBHOOK TABLES
-- ============================================================================
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_webhook_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "payments_select_own_or_admin" ON public.payments;
CREATE POLICY "payments_select_own_or_admin"
  ON public.payments FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.customers c WHERE c.id = customer_id AND c.profile_id = auth.uid())
    OR public.has_permission('orders.view')
  );

DROP POLICY IF EXISTS "payment_attempts_select_own_or_admin" ON public.payment_attempts;
CREATE POLICY "payment_attempts_select_own_or_admin"
  ON public.payment_attempts FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.orders o
      JOIN public.customers c ON c.id = o.customer_id
      WHERE o.id = order_id AND c.profile_id = auth.uid()
    )
    OR public.has_permission('orders.view')
  );

DROP POLICY IF EXISTS "payment_refunds_select_own_or_admin" ON public.payment_refunds;
CREATE POLICY "payment_refunds_select_own_or_admin"
  ON public.payment_refunds FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      JOIN public.customers c ON c.id = o.customer_id
      WHERE o.id = order_id AND c.profile_id = auth.uid()
    )
    OR public.has_permission('orders.view')
  );

DROP POLICY IF EXISTS "payment_webhook_events_admin_read" ON public.payment_webhook_events;
CREATE POLICY "payment_webhook_events_admin_read"
  ON public.payment_webhook_events FOR SELECT TO authenticated
  USING (public.has_role('admin') OR public.has_permission('settings.view') OR public.has_permission('orders.manage'));

-- Client writes are intentionally disallowed (Service Role Edge Functions & Security Definer RPCs only).


-- ============================================================================
-- SECTION 5: CONCURRENCY-SAFE INVOICE SEQUENCE & IMMUTABLE INVOICE RPC
-- ============================================================================
CREATE SEQUENCE IF NOT EXISTS public.invoice_number_seq START 1;

CREATE OR REPLACE FUNCTION public.generate_invoice_number(p_prefix TEXT DEFAULT NULL)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seq BIGINT;
  v_prefix TEXT;
BEGIN
  SELECT nextval('public.invoice_number_seq') INTO v_seq;
  v_prefix := COALESCE(
    NULLIF(upper(trim(p_prefix)), ''),
    (SELECT COALESCE(NULLIF(upper(trim(invoice_prefix)), ''), 'BB-INV') FROM public.business_settings WHERE singleton_key = 'default'),
    'BB-INV'
  );
  RETURN format('%s-%s-%s', v_prefix, to_char(now() AT TIME ZONE 'Asia/Kolkata', 'YYYYMMDD'), lpad(v_seq::text, 5, '0'));
END;
$$;

CREATE OR REPLACE FUNCTION public.issue_order_invoice(
  p_order_id UUID,
  p_actor_id UUID DEFAULT NULL,
  p_notes TEXT DEFAULT NULL
)
RETURNS public.invoices
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing public.invoices;
  v_order public.orders;
  v_settings public.business_settings;
  v_payment public.payments;
  v_inv_id UUID;
  v_inv_num TEXT;
  v_inv_type TEXT;
  v_gst_active BOOLEAN;
  v_seller_snapshot JSONB;
  v_buyer_snapshot JSONB;
  v_tax_breakdown JSONB := '[]'::jsonb;
  v_item RECORD;
  v_cust_profile_id UUID := NULL;
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found for invoice issuance';
  END IF;

  IF v_order.customer_id IS NOT NULL THEN
    SELECT profile_id INTO v_cust_profile_id FROM public.customers WHERE id = v_order.customer_id;
  END IF;

  -- Enforce caller authorization when executed via a user JWT (service_role runs with auth.uid() IS NULL)
  IF auth.uid() IS NOT NULL THEN
    IF NOT (public.has_permission('orders.manage') OR v_cust_profile_id = auth.uid()) THEN
      RAISE EXCEPTION 'Forbidden: insufficient permissions to issue invoice for this order';
    END IF;
  END IF;

  SELECT * INTO v_existing FROM public.invoices WHERE order_id = p_order_id;
  IF FOUND THEN
    RETURN v_existing;
  END IF;

  SELECT * INTO v_settings FROM public.business_settings WHERE singleton_key = 'default';
  SELECT * INTO v_payment
  FROM public.payments
  WHERE order_id = p_order_id
  ORDER BY created_at DESC
  LIMIT 1;

  v_gst_active := COALESCE(v_settings.is_gst_registered, false) = true AND NULLIF(trim(COALESCE(v_settings.gstin, '')), '') IS NOT NULL;
  v_inv_type := CASE WHEN v_gst_active THEN 'tax_invoice' ELSE 'order_receipt' END;
  v_inv_num := public.generate_invoice_number(v_settings.invoice_prefix);

  v_seller_snapshot := jsonb_build_object(
    'store_name', COALESCE(v_settings.store_name, 'Bite & Bliss'),
    'legal_business_name', v_settings.legal_business_name,
    'business_address', v_settings.business_address,
    'city', v_settings.city,
    'state', COALESCE(v_settings.registered_state, v_settings.state),
    'postal_code', v_settings.postal_code,
    'country', COALESCE(v_settings.country, 'India'),
    'contact_email', v_settings.contact_email,
    'contact_phone', v_settings.contact_phone,
    'gstin', CASE WHEN v_gst_active THEN v_settings.gstin ELSE NULL END,
    'fssai_number', v_settings.fssai_number,
    'is_gst_registered', v_gst_active
  );

  v_buyer_snapshot := jsonb_build_object(
    'name', v_order.customer_name_snapshot,
    'email', v_order.customer_email_snapshot,
    'phone', v_order.customer_phone_snapshot,
    'fulfilment_type', v_order.fulfilment_type,
    'address', v_order.delivery_address_snapshot
  );

  SELECT COALESCE(jsonb_agg(agg), '[]'::jsonb) INTO v_tax_breakdown
  FROM (
    SELECT
      c ->> 'component_type' AS component_type,
      (c ->> 'rate_percent')::numeric AS rate_percent,
      SUM((c ->> 'tax_amount')::numeric) AS tax_amount
    FROM public.order_items oi,
         jsonb_array_elements(oi.tax_components_snapshot) c
    WHERE oi.order_id = p_order_id
    GROUP BY c ->> 'component_type', (c ->> 'rate_percent')::numeric
  ) agg;

  INSERT INTO public.invoices (
    order_id,
    invoice_number,
    invoice_type,
    seller_snapshot,
    buyer_snapshot,
    subtotal_amount,
    discount_amount,
    delivery_charge,
    tax_amount,
    tax_breakdown_json,
    total_amount,
    payment_method_snapshot,
    payment_reference_snapshot,
    payment_status_snapshot,
    seller_gstin_snapshot,
    supply_type,
    shipping_tax_amount,
    notes,
    issued_by
  )
  VALUES (
    v_order.id,
    v_inv_num,
    v_inv_type,
    v_seller_snapshot,
    v_buyer_snapshot,
    v_order.subtotal_amount,
    v_order.discount_amount,
    v_order.delivery_charge,
    v_order.tax_amount,
    v_tax_breakdown,
    v_order.total_amount,
    v_order.payment_method::text,
    COALESCE(v_payment.razorpay_payment_id, v_order.payment_method::text),
    v_order.payment_status::text,
    CASE WHEN v_gst_active THEN v_settings.gstin ELSE NULL END,
    COALESCE(v_order.tax_supply_type, 'none'),
    COALESCE(v_order.shipping_tax_amount, 0),
    COALESCE(NULLIF(trim(p_notes), ''), v_settings.invoice_terms),
    COALESCE(p_actor_id, auth.uid())
  )
  RETURNING id INTO v_inv_id;

  FOR v_item IN
    SELECT * FROM public.order_items WHERE order_id = v_order.id ORDER BY created_at ASC
  LOOP
    INSERT INTO public.invoice_items (
      invoice_id,
      order_item_id,
      description_snapshot,
      sku_snapshot,
      hsn_code_snapshot,
      quantity,
      unit_price,
      discount_amount,
      taxable_value,
      tax_amount,
      tax_breakdown_json,
      line_total
    )
    VALUES (
      v_inv_id,
      v_item.id,
      CASE
        WHEN v_item.variant_snapshot ? 'variant_name' AND NULLIF(v_item.variant_snapshot ->> 'variant_name', '') IS NOT NULL
        THEN format('%s (%s)', v_item.product_name_snapshot, v_item.variant_snapshot ->> 'variant_name')
        ELSE v_item.product_name_snapshot
      END,
      v_item.sku_snapshot,
      v_item.hsn_code_snapshot,
      v_item.quantity,
      v_item.unit_price,
      v_item.discount_amount,
      CASE WHEN COALESCE(v_item.taxable_value, 0) > 0 THEN v_item.taxable_value ELSE ROUND(v_item.unit_price * v_item.quantity - v_item.discount_amount, 2) END,
      v_item.tax_amount,
      v_item.tax_components_snapshot,
      v_item.line_total
    );
  END LOOP;

  IF v_cust_profile_id IS NOT NULL THEN
    INSERT INTO public.notifications (recipient_user_id, title, message, notification_type, entity_type, entity_id)
    VALUES (
      v_cust_profile_id,
      format('Invoice Ready — %s', v_order.order_number),
      format('Document %s for order %s is now available to view and download.', v_inv_num, v_order.order_number),
      'invoice', 'invoices', v_inv_id
    );
  END IF;

  SELECT * INTO v_existing FROM public.invoices WHERE id = v_inv_id;
  RETURN v_existing;
END;
$$;


-- ============================================================================
-- SECTION 6: TRUSTED GST + SHIPPING PREVIEW & PHASE 4 ORDER PLACEMENT UPDATE
-- ============================================================================
-- Replace the 4-argument Phase 2 overload cleanly without CASCADE so PostgreSQL
-- never sees an ambiguous overload alongside the 5-argument Phase 4 signature.
DROP FUNCTION IF EXISTS public.preview_checkout_totals(JSONB, public.fulfilment_type, TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.preview_checkout_totals(
  p_items JSONB,
  p_fulfilment_type public.fulfilment_type DEFAULT 'delivery',
  p_postal_code TEXT DEFAULT NULL,
  p_coupon_code TEXT DEFAULT NULL,
  p_delivery_state TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_settings public.business_settings;
  v_customer_id UUID := NULL;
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
  v_shipping_tax NUMERIC(12, 2) := 0;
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
  v_line_after_disc NUMERIC(12, 2);
  v_line_taxable NUMERIC(12, 2);
  v_line_tax NUMERIC(12, 2);
  v_total_rate NUMERIC(8, 3);
  v_tax_cfg public.tax_configurations;
  v_gst_active BOOLEAN;
  v_seller_state TEXT;
  v_buyer_state TEXT;
  v_is_intra BOOLEAN;
  v_supply_type TEXT := 'none';
  v_delivery_exclusive_extra NUMERIC(12, 2) := 0;
  v_item_exclusive_tax NUMERIC(12, 2) := 0;
  v_has_inclusive BOOLEAN := false;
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
      'shipping_tax_amount', 0,
      'tax_applicable', false,
      'tax_amount', 0,
      'tax_breakdown', '[]'::jsonb,
      'total_amount', 0,
      'supply_type', 'none'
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
      'hsn_code', v_prod.hsn_code,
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

  -- Delivery / Pickup rules
  v_zone := NULL;
  IF p_fulfilment_type = 'pickup' THEN
    IF NOT COALESCE(v_settings.pickup_enabled, false) THEN
      v_errors := array_append(v_errors, 'Customer pickup is currently unavailable.');
    END IF;
    v_delivery_charge := 0;
  ELSE
    IF NOT COALESCE(v_settings.delivery_enabled, true) THEN
      v_errors := array_append(v_errors, 'Local delivery is currently disabled.');
    ELSIF NULLIF(trim(COALESCE(p_postal_code, '')), '') IS NOT NULL THEN
      SELECT * INTO v_zone
      FROM public.delivery_zones
      WHERE is_active = true
        AND trim(p_postal_code) = ANY(postal_codes)
      LIMIT 1;

      IF NOT FOUND THEN
        IF EXISTS (SELECT 1 FROM public.delivery_zones WHERE is_active = true) THEN
          v_errors := array_append(v_errors, format('Sorry, we do not deliver to postal code %s yet.', trim(p_postal_code)));
        ELSE
          IF v_settings.free_delivery_threshold IS NOT NULL AND v_subtotal >= v_settings.free_delivery_threshold THEN
            v_delivery_charge := 0;
          ELSE
            v_delivery_charge := COALESCE(v_settings.default_delivery_charge, 0);
          END IF;
        END IF;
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
    ELSE
      IF v_settings.free_delivery_threshold IS NOT NULL AND v_subtotal >= v_settings.free_delivery_threshold THEN
        v_delivery_charge := 0;
      ELSE
        v_delivery_charge := COALESCE(v_settings.default_delivery_charge, 0);
      END IF;
    END IF;
  END IF;

  -- GST Tax Engine (ONLY active when business_settings.is_gst_registered = true AND GSTIN is present)
  v_gst_active := COALESCE(v_settings.is_gst_registered, false) = true AND NULLIF(trim(COALESCE(v_settings.gstin, '')), '') IS NOT NULL;
  v_seller_state := lower(trim(COALESCE(v_settings.registered_state, v_settings.state, '')));
  v_buyer_state := lower(trim(COALESCE(p_delivery_state, '')));

  IF v_gst_active THEN
    IF v_seller_state <> '' AND v_buyer_state <> '' THEN
      v_is_intra := (v_seller_state = v_buyer_state);
      v_supply_type := CASE WHEN v_is_intra THEN 'intra_state' ELSE 'inter_state' END;
    ELSE
      v_is_intra := true;
      v_supply_type := 'intra_state';
    END IF;

    IF v_subtotal > 0 THEN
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
            v_is_intra := CASE
              WHEN v_seller_state <> '' AND v_buyer_state <> '' THEN (v_seller_state = v_buyer_state)
              ELSE COALESCE(v_tax_cfg.is_intra_state_default, true)
            END;
            v_line_after_disc := ROUND((v_item ->> 'line_subtotal')::numeric * GREATEST(v_subtotal - v_discount_amount, 0) / v_subtotal, 2);

            SELECT COALESCE(SUM(rate_percent), 0) INTO v_total_rate
            FROM public.tax_components
            WHERE tax_configuration_id = v_tax_cfg.id
              AND is_active = true
              AND component_type <> 'NONE'
              AND ((v_is_intra AND component_type IN ('CGST', 'SGST')) OR (NOT v_is_intra AND component_type = 'IGST'));

            IF COALESCE(v_tax_cfg.pricing_mode, 'exclusive') = 'inclusive' AND v_total_rate > 0 THEN
              v_has_inclusive := true;
              v_line_taxable := ROUND(v_line_after_disc * 100.0 / (100.0 + v_total_rate), 2);
            ELSE
              v_line_taxable := v_line_after_disc;
            END IF;

            FOR v_tax_comp IN
              SELECT component_type, rate_percent
              FROM public.tax_components
              WHERE tax_configuration_id = v_tax_cfg.id
                AND is_active = true
                AND component_type <> 'NONE'
                AND ((v_is_intra AND component_type IN ('CGST', 'SGST')) OR (NOT v_is_intra AND component_type = 'IGST'))
            LOOP
              v_line_tax := ROUND(v_line_taxable * v_tax_comp.rate_percent / 100.0, 2);
              v_tax_amount := v_tax_amount + v_line_tax;
              IF COALESCE(v_tax_cfg.pricing_mode, 'exclusive') = 'exclusive' THEN
                v_item_exclusive_tax := v_item_exclusive_tax + v_line_tax;
              END IF;
              v_tax_breakdown := v_tax_breakdown || jsonb_build_object(
                'component_type', v_tax_comp.component_type,
                'rate_percent', v_tax_comp.rate_percent,
                'taxable_amount', v_line_taxable,
                'tax_amount', v_line_tax,
                'pricing_mode', COALESCE(v_tax_cfg.pricing_mode, 'exclusive')
              );
            END LOOP;
          END IF;
        END IF;
      END LOOP;
    END IF;

    -- Optional shipping tax
    IF COALESCE(v_settings.shipping_taxable, false) = true AND v_delivery_charge > 0 AND v_settings.shipping_tax_configuration_id IS NOT NULL THEN
      SELECT * INTO v_tax_cfg
      FROM public.tax_configurations
      WHERE id = v_settings.shipping_tax_configuration_id AND is_active = true AND tax_type <> 'none';
      IF FOUND THEN
        FOR v_tax_comp IN
          SELECT component_type, rate_percent
          FROM public.tax_components
          WHERE tax_configuration_id = v_tax_cfg.id
            AND is_active = true
            AND component_type <> 'NONE'
            AND ((v_supply_type <> 'inter_state' AND component_type IN ('CGST', 'SGST')) OR (v_supply_type = 'inter_state' AND component_type = 'IGST'))
        LOOP
          v_line_tax := ROUND(v_delivery_charge * v_tax_comp.rate_percent / 100.0, 2);
          v_shipping_tax := v_shipping_tax + v_line_tax;
          v_tax_amount := v_tax_amount + v_line_tax;
          v_delivery_exclusive_extra := v_delivery_exclusive_extra + v_line_tax;
          v_tax_breakdown := v_tax_breakdown || jsonb_build_object(
            'component_type', format('Shipping %s', v_tax_comp.component_type),
            'rate_percent', v_tax_comp.rate_percent,
            'taxable_amount', v_delivery_charge,
            'tax_amount', v_line_tax,
            'pricing_mode', 'exclusive'
          );
        END LOOP;
      END IF;
    END IF;
  END IF;

  v_total_amount := ROUND(GREATEST(v_subtotal - v_discount_amount, 0) + v_delivery_charge + v_item_exclusive_tax + v_delivery_exclusive_extra, 2);

  RETURN jsonb_build_object(
    'valid', cardinality(v_errors) = 0,
    'errors', v_errors,
    'items', v_item_results,
    'subtotal_amount', v_subtotal,
    'discount_amount', v_discount_amount,
    'coupon', v_coupon_res,
    'delivery_zone', CASE WHEN v_zone.id IS NOT NULL THEN jsonb_build_object('id', v_zone.id, 'zone_name', v_zone.zone_name, 'city', v_zone.city, 'delivery_charge', v_delivery_charge, 'free_delivery_above', v_zone.free_delivery_above, 'min_order_amount', v_zone.min_order_amount) ELSE NULL END,
    'delivery_charge', v_delivery_charge,
    'shipping_tax_amount', v_shipping_tax,
    'tax_applicable', v_gst_active AND v_tax_amount > 0,
    'tax_amount', v_tax_amount,
    'tax_breakdown', v_tax_breakdown,
    'pricing_mode', CASE WHEN v_has_inclusive THEN 'inclusive' ELSE 'exclusive' END,
    'supply_type', v_supply_type,
    'total_amount', v_total_amount
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.preview_checkout_totals(JSONB, public.fulfilment_type, TEXT, TEXT, TEXT) TO anon, authenticated, service_role;

-- Update place_customer_order so Razorpay awaits server-side gateway creation/verification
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
  v_awaiting_gateway BOOLEAN := COALESCE((p_payload ->> 'awaiting_gateway_payment')::boolean, false);
  v_address JSONB := p_payload -> 'delivery_address';
  v_postal_code TEXT := trim(COALESCE(p_payload -> 'delivery_address' ->> 'postal_code', ''));
  v_delivery_state TEXT := trim(COALESCE(p_payload -> 'delivery_address' ->> 'state', ''));
  v_slot_id UUID := NULLIF(p_payload ->> 'delivery_slot_id', '')::uuid;
  v_scheduled_date DATE := NULLIF(p_payload ->> 'scheduled_date', '')::date;
  v_coupon_code TEXT := NULLIF(trim(COALESCE(p_payload ->> 'coupon_code', '')), '');
  v_notes TEXT := NULLIF(trim(COALESCE(p_payload ->> 'customer_notes', '')), '');
  v_items JSONB := p_payload -> 'items';
  v_preview JSONB;
  v_slot public.delivery_slots;
  v_slot_used INTEGER;
  v_order_id UUID;
  v_order_number TEXT;
  v_lookup_token TEXT := replace(gen_random_uuid()::text, '-', '');
  v_item JSONB;
  v_prod public.products;
  v_var public.product_variants;
  v_inv public.inventory_items;
  v_qty INTEGER;
  v_deduct INTEGER;
  v_coupon_id UUID := NULL;
  v_zone_id UUID := NULL;
  v_item_tax NUMERIC(12, 2);
  v_tax_cfg public.tax_configurations;
  v_tax_comp RECORD;
  v_item_tax_json JSONB;
  v_line_after_disc NUMERIC(12, 2);
  v_line_taxable NUMERIC(12, 2);
  v_total_rate NUMERIC(8, 3);
  v_subtotal NUMERIC(12, 2);
  v_discount NUMERIC(12, 2);
  v_gst_active BOOLEAN;
  v_is_intra BOOLEAN;
  v_init_order_status public.order_status;
  v_init_payment_status public.payment_status_type;
BEGIN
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

  SELECT * INTO v_settings FROM public.business_settings WHERE singleton_key = 'default';
  IF COALESCE(v_settings.store_status, 'open') <> 'open' THEN
    RAISE EXCEPTION 'Bite & Bliss is not accepting new orders at the moment (store status: %).', v_settings.store_status;
  END IF;

  IF v_payment_method = 'cod' AND NOT COALESCE(v_settings.cod_enabled, true) THEN
    RAISE EXCEPTION 'Cash on Delivery is currently disabled.';
  END IF;

  -- Never trust client-claimed Razorpay success if not verified server-side
  IF v_payment_method = 'razorpay' AND NOT v_awaiting_gateway THEN
    RAISE EXCEPTION 'Please initialize Razorpay payment through the server checkout flow.';
  END IF;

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
  ELSE
    RAISE EXCEPTION 'Authentication is required to place an order.';
  END IF;

  IF v_cust_name = '' OR v_cust_phone = '' THEN
    RAISE EXCEPTION 'Customer full name and phone number are required.';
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

  IF v_slot_id IS NOT NULL THEN
    SELECT * INTO v_slot FROM public.delivery_slots WHERE id = v_slot_id AND is_active = true FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Selected delivery time slot is not available.'; END IF;
    IF v_scheduled_date IS NULL THEN RAISE EXCEPTION 'Scheduled date is required when selecting a delivery time slot.'; END IF;
    IF v_scheduled_date < (now() AT TIME ZONE 'Asia/Kolkata')::date THEN RAISE EXCEPTION 'Scheduled date cannot be in the past.'; END IF;
    IF v_slot.max_orders IS NOT NULL THEN
      SELECT count(*) INTO v_slot_used FROM public.orders WHERE delivery_slot_id = v_slot_id AND scheduled_date = v_scheduled_date AND order_status <> 'cancelled';
      IF v_slot_used >= v_slot.max_orders THEN RAISE EXCEPTION 'Selected delivery slot is fully booked for %.', v_scheduled_date; END IF;
    END IF;
  END IF;

  v_preview := public.preview_checkout_totals(v_items, v_fulfilment, v_postal_code, v_coupon_code, v_delivery_state);
  IF NOT COALESCE((v_preview ->> 'valid')::boolean, false) THEN
    RAISE EXCEPTION '%', COALESCE((v_preview -> 'errors' ->> 0), 'Checkout validation failed.');
  END IF;

  v_subtotal := (v_preview ->> 'subtotal_amount')::numeric;
  v_discount := (v_preview ->> 'discount_amount')::numeric;
  IF v_preview -> 'delivery_zone' IS NOT NULL AND v_preview -> 'delivery_zone' <> 'null'::jsonb THEN
    v_zone_id := (v_preview -> 'delivery_zone' ->> 'id')::uuid;
  END IF;

  IF v_coupon_code IS NOT NULL AND v_preview -> 'coupon' IS NOT NULL AND (v_preview -> 'coupon' ->> 'valid')::boolean THEN
    v_coupon_id := (v_preview -> 'coupon' ->> 'coupon_id')::uuid;
    PERFORM 1 FROM public.coupons WHERE id = v_coupon_id FOR UPDATE;
  END IF;

  IF v_payment_method = 'cod' THEN
    v_init_order_status := 'placed';
    v_init_payment_status := 'cod_pending';
  ELSIF v_awaiting_gateway THEN
    v_init_order_status := 'payment_pending';
    v_init_payment_status := 'pending';
  ELSE
    v_init_order_status := 'placed';
    v_init_payment_status := 'pending';
  END IF;

  v_order_number := 'BB-' || to_char(now() AT TIME ZONE 'Asia/Kolkata', 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 5));
  v_gst_active := COALESCE(v_settings.is_gst_registered, false) = true AND NULLIF(trim(COALESCE(v_settings.gstin, '')), '') IS NOT NULL;

  INSERT INTO public.orders (
    order_number, customer_id, customer_name_snapshot, customer_email_snapshot, customer_phone_snapshot,
    fulfilment_type, delivery_address_snapshot, delivery_zone_id, delivery_slot_id, scheduled_date,
    coupon_id, coupon_code_snapshot, subtotal_amount, discount_amount, delivery_charge, shipping_tax_amount,
    tax_amount, total_amount, currency_code, payment_method, payment_status, order_status,
    pricing_mode_snapshot, seller_state_snapshot, buyer_state_snapshot, tax_supply_type,
    customer_notes, guest_lookup_token, idempotency_key
  )
  VALUES (
    v_order_number, v_customer_id, v_cust_name, v_cust_email, v_cust_phone,
    v_fulfilment,
    CASE WHEN v_fulfilment = 'delivery' THEN v_address ELSE jsonb_build_object('pickup_address', v_settings.pickup_address) END,
    v_zone_id, v_slot_id, v_scheduled_date,
    v_coupon_id,
    CASE WHEN v_coupon_id IS NOT NULL THEN upper(v_coupon_code) ELSE NULL END,
    v_subtotal, v_discount, (v_preview ->> 'delivery_charge')::numeric, COALESCE((v_preview ->> 'shipping_tax_amount')::numeric, 0),
    (v_preview ->> 'tax_amount')::numeric, (v_preview ->> 'total_amount')::numeric,
    COALESCE(v_settings.currency_code, 'INR'), v_payment_method, v_init_payment_status, v_init_order_status,
    COALESCE(v_preview ->> 'pricing_mode', 'exclusive'),
    COALESCE(v_settings.registered_state, v_settings.state),
    NULLIF(v_delivery_state, ''),
    COALESCE(v_preview ->> 'supply_type', 'none'),
    v_notes, v_lookup_token, v_idem_key
  )
  RETURNING id INTO v_order_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(v_preview -> 'items') LOOP
    v_qty := (v_item ->> 'quantity')::integer;
    SELECT * INTO v_prod FROM public.products WHERE id = (v_item ->> 'product_id')::uuid;
    v_var := NULL;
    IF NULLIF(v_item ->> 'variant_id', '') IS NOT NULL THEN
      SELECT * INTO v_var FROM public.product_variants WHERE id = (v_item ->> 'variant_id')::uuid;
    END IF;

    -- Deduct inventory when COD or confirmed; for payment_pending keep check and deduct now atomically (restored on cancel/fail)
    SELECT * INTO v_inv FROM public.inventory_items WHERE product_id = v_prod.id AND (variant_id IS NOT DISTINCT FROM v_var.id) FOR UPDATE;
    IF NOT FOUND AND v_var.id IS NOT NULL THEN
      SELECT * INTO v_inv FROM public.inventory_items WHERE product_id = v_prod.id AND variant_id IS NULL FOR UPDATE;
    END IF;

    IF FOUND AND v_inv.track_inventory = true THEN
      IF v_inv.allow_backorder = false AND v_inv.available_quantity < v_qty THEN
        RAISE EXCEPTION 'Insufficient stock for "%".', v_prod.name;
      END IF;
      v_deduct := LEAST(v_inv.available_quantity, v_qty);
      IF v_deduct > 0 THEN
        UPDATE public.inventory_items SET stock_quantity = stock_quantity - v_deduct WHERE id = v_inv.id;
        INSERT INTO public.inventory_movements (
          inventory_item_id, product_id, variant_id, movement_type,
          quantity_delta, previous_quantity, new_quantity, reason, reference_order_id, performed_by
        )
        VALUES (
          v_inv.id, v_inv.product_id, v_inv.variant_id, 'sale',
          -v_deduct, v_inv.stock_quantity, v_inv.stock_quantity - v_deduct,
          format('Order %s created', v_order_number), v_order_id, auth.uid()
        );
      END IF;
    END IF;

    v_tax_cfg := NULL;
    v_item_tax := 0;
    v_item_tax_json := '[]'::jsonb;
    v_line_after_disc := CASE WHEN v_subtotal > 0 THEN ROUND((v_item ->> 'line_subtotal')::numeric * GREATEST(v_subtotal - v_discount, 0) / v_subtotal, 2) ELSE 0 END;
    v_line_taxable := v_line_after_disc;

    IF v_gst_active AND v_prod.tax_configuration_id IS NOT NULL AND v_subtotal > 0 THEN
      SELECT * INTO v_tax_cfg FROM public.tax_configurations WHERE id = v_prod.tax_configuration_id AND is_active = true AND tax_type <> 'none';
      IF FOUND THEN
        v_is_intra := COALESCE(v_preview ->> 'supply_type', 'intra_state') <> 'inter_state';
        SELECT COALESCE(SUM(rate_percent), 0) INTO v_total_rate
        FROM public.tax_components
        WHERE tax_configuration_id = v_tax_cfg.id AND is_active = true AND component_type <> 'NONE'
          AND ((v_is_intra AND component_type IN ('CGST', 'SGST')) OR (NOT v_is_intra AND component_type = 'IGST'));

        IF COALESCE(v_tax_cfg.pricing_mode, 'exclusive') = 'inclusive' AND v_total_rate > 0 THEN
          v_line_taxable := ROUND(v_line_after_disc * 100.0 / (100.0 + v_total_rate), 2);
        END IF;

        FOR v_tax_comp IN
          SELECT component_type, rate_percent
          FROM public.tax_components
          WHERE tax_configuration_id = v_tax_cfg.id AND is_active = true AND component_type <> 'NONE'
            AND ((v_is_intra AND component_type IN ('CGST', 'SGST')) OR (NOT v_is_intra AND component_type = 'IGST'))
        LOOP
          v_item_tax := v_item_tax + ROUND(v_line_taxable * v_tax_comp.rate_percent / 100.0, 2);
          v_item_tax_json := v_item_tax_json || jsonb_build_object(
            'component_type', v_tax_comp.component_type,
            'rate_percent', v_tax_comp.rate_percent,
            'taxable_amount', v_line_taxable,
            'tax_amount', ROUND(v_line_taxable * v_tax_comp.rate_percent / 100.0, 2)
          );
        END LOOP;
      ELSE
        v_tax_cfg := NULL;
      END IF;
    END IF;

    INSERT INTO public.order_items (
      order_id, product_id, variant_id, product_name_snapshot, sku_snapshot, hsn_code_snapshot,
      variant_snapshot, customization_snapshot, quantity, unit_price,
      discount_amount, taxable_value, tax_amount, tax_components_snapshot, line_total
    )
    VALUES (
      v_order_id, v_prod.id, v_var.id, v_prod.name, COALESCE(v_var.sku, v_prod.sku), v_prod.hsn_code,
      CASE WHEN v_var.id IS NOT NULL THEN jsonb_build_object('variant_name', v_var.variant_name, 'weight_label', v_var.weight_label, 'flavour', v_var.flavour, 'is_eggless', v_var.is_eggless) ELSE '{}'::jsonb END,
      COALESCE(v_item -> 'customizations', '[]'::jsonb),
      v_qty, (v_item ->> 'unit_price')::numeric,
      GREATEST(ROUND((v_item ->> 'line_subtotal')::numeric - v_line_after_disc, 2), 0),
      v_line_taxable, v_item_tax, v_item_tax_json,
      CASE WHEN v_tax_cfg.id IS NOT NULL AND COALESCE(v_tax_cfg.pricing_mode, 'exclusive') = 'inclusive'
        THEN v_line_after_disc
        ELSE ROUND(v_line_after_disc + v_item_tax, 2)
      END
    );
  END LOOP;

  INSERT INTO public.order_status_history (order_id, from_status, to_status, note, changed_by)
  VALUES (
    v_order_id,
    NULL,
    v_init_order_status,
    CASE WHEN v_awaiting_gateway THEN 'Order initialized awaiting Razorpay payment verification' ELSE 'Order placed via storefront' END,
    auth.uid()
  );

  -- Record initial COD payment row & generate order receipt when COD
  IF v_payment_method = 'cod' THEN
    INSERT INTO public.payments (order_id, customer_id, user_id, provider, method, amount, currency, status, verification_status)
    VALUES (v_order_id, v_customer_id, auth.uid(), 'cod', 'cod', (v_preview ->> 'total_amount')::numeric, COALESCE(v_settings.currency_code, 'INR'), 'cod_pending', 'verified');

    IF COALESCE(v_settings.invoice_enabled, true) THEN
      PERFORM public.issue_order_invoice(v_order_id, auth.uid(), NULL);
    END IF;
  END IF;

  IF v_coupon_id IS NOT NULL THEN
    UPDATE public.coupons SET times_used = times_used + 1 WHERE id = v_coupon_id;
  END IF;

  IF v_customer_id IS NOT NULL AND NOT v_awaiting_gateway THEN
    DELETE FROM public.cart_items WHERE cart_id IN (SELECT id FROM public.carts WHERE customer_id = v_customer_id);
  END IF;

  INSERT INTO public.notifications (recipient_user_id, title, message, notification_type, entity_type, entity_id)
  VALUES (
    NULL,
    format('New Order %s', v_order_number),
    format('%s placed a %s order of ₹%s.', v_cust_name, v_fulfilment::text, to_char((v_preview ->> 'total_amount')::numeric, 'FM999999990.00')),
    'order', 'orders', v_order_id
  );

  IF auth.uid() IS NOT NULL THEN
    INSERT INTO public.notifications (recipient_user_id, title, message, notification_type, entity_type, entity_id)
    VALUES (
      auth.uid(),
      format('Order Placed — %s', v_order_number),
      CASE
        WHEN v_awaiting_gateway THEN format('Order %s initialized for online payment (₹%s).', v_order_number, to_char((v_preview ->> 'total_amount')::numeric, 'FM999999990.00'))
        ELSE format('Thank you! Your order %s (₹%s) has been placed.', v_order_number, to_char((v_preview ->> 'total_amount')::numeric, 'FM999999990.00'))
      END,
      'order', 'orders', v_order_id
    );
  END IF;

  RETURN jsonb_build_object(
    'order_id', v_order_id,
    'order_number', v_order_number,
    'guest_lookup_token', v_lookup_token,
    'total_amount', (v_preview ->> 'total_amount')::numeric,
    'order_status', v_init_order_status::text,
    'payment_status', v_init_payment_status::text,
    'created_at', now()
  );
END;
$$;


-- ============================================================================
-- SECTION 7: ATOMIC PAYMENT CONFIRMATION, FAILURE & REFUND RPCs
-- (Invoked by trusted Supabase Edge Functions using service role ONLY)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.confirm_verified_razorpay_payment(
  p_razorpay_order_id TEXT,
  p_razorpay_payment_id TEXT,
  p_amount_paise BIGINT,
  p_currency TEXT,
  p_method TEXT DEFAULT NULL,
  p_source TEXT DEFAULT 'verify_api',
  p_actor_user_id UUID DEFAULT NULL,
  p_raw_meta JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_payment public.payments;
  v_order public.orders;
  v_settings public.business_settings;
  v_expected_paise BIGINT;
  v_next_order_status public.order_status;
  v_invoice public.invoices;
BEGIN
  SELECT * INTO v_payment
  FROM public.payments
  WHERE razorpay_order_id = trim(p_razorpay_order_id)
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment record not found for Razorpay order %', p_razorpay_order_id;
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = v_payment.order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found for payment %', v_payment.id;
  END IF;

  -- Idempotency: already verified & paid with same payment ID
  IF v_payment.status = 'paid' AND v_payment.verification_status = 'verified' THEN
    SELECT * INTO v_invoice FROM public.invoices WHERE order_id = v_order.id;
    RETURN jsonb_build_object(
      'already_processed', true,
      'order_id', v_order.id,
      'order_number', v_order.order_number,
      'order_status', v_order.order_status::text,
      'payment_status', v_order.payment_status::text,
      'razorpay_payment_id', v_payment.razorpay_payment_id,
      'invoice_number', v_invoice.invoice_number
    );
  END IF;

  v_expected_paise := ROUND(v_order.total_amount * 100)::bigint;
  IF p_amount_paise IS DISTINCT FROM v_expected_paise THEN
    RAISE EXCEPTION 'Payment amount mismatch: expected % paise, received % paise', v_expected_paise, p_amount_paise;
  END IF;

  IF upper(COALESCE(p_currency, 'INR')) <> upper(COALESCE(v_order.currency_code, 'INR')) THEN
    RAISE EXCEPTION 'Currency mismatch: expected %, received %', v_order.currency_code, p_currency;
  END IF;

  UPDATE public.payments
  SET razorpay_payment_id = trim(p_razorpay_payment_id),
      method = COALESCE(NULLIF(trim(p_method), ''), method, 'razorpay'),
      status = 'paid',
      verification_status = 'verified',
      failure_reason = NULL,
      captured_at = COALESCE(captured_at, now()),
      metadata_json = COALESCE(metadata_json, '{}'::jsonb) || COALESCE(p_raw_meta, '{}'::jsonb)
  WHERE id = v_payment.id;

  UPDATE public.payment_attempts
  SET razorpay_payment_id = trim(p_razorpay_payment_id),
      status = 'captured'
  WHERE payment_id = v_payment.id
    AND razorpay_order_id = trim(p_razorpay_order_id)
    AND status IN ('created', 'pending', 'authorized');

  v_next_order_status := CASE
    WHEN v_order.order_status IN ('payment_pending', 'payment_failed') THEN 'placed'::public.order_status
    ELSE v_order.order_status
  END;

  UPDATE public.orders
  SET payment_status = 'paid',
      order_status = v_next_order_status
  WHERE id = v_order.id;

  IF v_next_order_status IS DISTINCT FROM v_order.order_status THEN
    INSERT INTO public.order_status_history (order_id, from_status, to_status, note, changed_by)
    VALUES (
      v_order.id,
      v_order.order_status,
      v_next_order_status,
      format('Payment verified (%s) — Ref: %s', p_source, trim(p_razorpay_payment_id)),
      p_actor_user_id
    );
  END IF;

  SELECT * INTO v_settings FROM public.business_settings WHERE singleton_key = 'default';
  IF COALESCE(v_settings.invoice_enabled, true) AND COALESCE(v_settings.invoice_auto_generate_on_paid, true) THEN
    SELECT * INTO v_invoice FROM public.issue_order_invoice(v_order.id, p_actor_user_id, NULL);
  ELSE
    SELECT * INTO v_invoice FROM public.invoices WHERE order_id = v_order.id;
  END IF;

  IF v_order.customer_id IS NOT NULL THEN
    DELETE FROM public.cart_items WHERE cart_id IN (SELECT id FROM public.carts WHERE customer_id = v_order.customer_id);
  END IF;

  INSERT INTO public.notifications (recipient_user_id, title, message, notification_type, entity_type, entity_id)
  VALUES (
    NULL,
    format('Payment Confirmed — %s', v_order.order_number),
    format('Verified online payment of ₹%s (%s).', to_char(v_order.total_amount, 'FM999999990.00'), trim(p_razorpay_payment_id)),
    'payment', 'orders', v_order.id
  );

  IF v_payment.user_id IS NOT NULL THEN
    INSERT INTO public.notifications (recipient_user_id, title, message, notification_type, entity_type, entity_id)
    VALUES (
      v_payment.user_id,
      format('Payment Successful — %s', v_order.order_number),
      format('Your payment of ₹%s is verified (Ref: %s).', to_char(v_order.total_amount, 'FM999999990.00'), trim(p_razorpay_payment_id)),
      'payment', 'orders', v_order.id
    );
  END IF;

  RETURN jsonb_build_object(
    'already_processed', false,
    'order_id', v_order.id,
    'order_number', v_order.order_number,
    'order_status', v_next_order_status::text,
    'payment_status', 'paid',
    'razorpay_payment_id', trim(p_razorpay_payment_id),
    'invoice_number', v_invoice.invoice_number,
    'customer_email', v_order.customer_email_snapshot,
    'customer_name', v_order.customer_name_snapshot,
    'total_amount', v_order.total_amount
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.record_failed_razorpay_payment(
  p_razorpay_order_id TEXT,
  p_razorpay_payment_id TEXT DEFAULT NULL,
  p_reason TEXT DEFAULT 'Payment failed or cancelled'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_payment public.payments;
  v_order public.orders;
BEGIN
  SELECT * INTO v_payment FROM public.payments WHERE razorpay_order_id = trim(p_razorpay_order_id) FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('updated', false, 'reason', 'payment_not_found');
  END IF;

  IF v_payment.status = 'paid' THEN
    RETURN jsonb_build_object('updated', false, 'reason', 'already_paid');
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = v_payment.order_id FOR UPDATE;

  UPDATE public.payments
  SET razorpay_payment_id = COALESCE(NULLIF(trim(p_razorpay_payment_id), ''), razorpay_payment_id),
      status = 'failed',
      verification_status = 'failed',
      failure_reason = left(COALESCE(p_reason, 'Payment failed'), 500)
  WHERE id = v_payment.id;

  UPDATE public.payment_attempts
  SET razorpay_payment_id = COALESCE(NULLIF(trim(p_razorpay_payment_id), ''), razorpay_payment_id),
      status = 'failed',
      error_description = left(COALESCE(p_reason, 'Payment failed'), 500)
  WHERE payment_id = v_payment.id AND razorpay_order_id = trim(p_razorpay_order_id) AND status IN ('created', 'pending');

  IF v_order.id IS NOT NULL AND v_order.order_status = 'payment_pending' THEN
    UPDATE public.orders
    SET payment_status = 'failed',
        order_status = 'payment_failed'
    WHERE id = v_order.id;

    INSERT INTO public.order_status_history (order_id, from_status, to_status, note)
    VALUES (v_order.id, v_order.order_status, 'payment_failed', left(COALESCE(p_reason, 'Payment failed'), 500));
  END IF;

  IF v_payment.user_id IS NOT NULL AND v_order.id IS NOT NULL THEN
    INSERT INTO public.notifications (recipient_user_id, title, message, notification_type, entity_type, entity_id)
    VALUES (
      v_payment.user_id,
      format('Payment Failed — %s', v_order.order_number),
      left(format('Payment was not completed for order %s: %s. You can safely retry payment from your account.', v_order.order_number, COALESCE(p_reason, 'Payment failed')), 500),
      'payment', 'orders', v_order.id
    );
  END IF;

  RETURN jsonb_build_object('updated', true, 'order_id', v_order.id, 'order_number', v_order.order_number);
END;
$$;

CREATE OR REPLACE FUNCTION public.record_razorpay_refund(
  p_razorpay_payment_id TEXT,
  p_razorpay_refund_id TEXT,
  p_amount_paise BIGINT,
  p_refund_status TEXT DEFAULT 'processed',
  p_reason TEXT DEFAULT NULL,
  p_actor_user_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_payment public.payments;
  v_order public.orders;
  v_refund_amt NUMERIC(12, 2);
  v_total_refunded NUMERIC(12, 2);
  v_next_pay_status public.payment_status_type;
  v_next_refund_status TEXT;
BEGIN
  SELECT * INTO v_payment FROM public.payments WHERE razorpay_payment_id = trim(p_razorpay_payment_id) FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment not found for Razorpay payment %', p_razorpay_payment_id;
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = v_payment.order_id FOR UPDATE;
  v_refund_amt := ROUND(GREATEST(p_amount_paise, 0) / 100.0, 2);

  INSERT INTO public.payment_refunds (
    payment_id, order_id, razorpay_refund_id, amount, currency, status, reason, initiated_by, processed_at
  )
  VALUES (
    v_payment.id,
    v_payment.order_id,
    trim(p_razorpay_refund_id),
    v_refund_amt,
    v_payment.currency,
    CASE WHEN p_refund_status IN ('pending', 'processed', 'failed') THEN p_refund_status ELSE 'processed' END,
    p_reason,
    p_actor_user_id,
    CASE WHEN p_refund_status = 'processed' THEN now() ELSE NULL END
  )
  ON CONFLICT (razorpay_refund_id) DO UPDATE
    SET status = EXCLUDED.status,
        processed_at = COALESCE(public.payment_refunds.processed_at, EXCLUDED.processed_at);

  SELECT COALESCE(SUM(amount), 0) INTO v_total_refunded
  FROM public.payment_refunds
  WHERE payment_id = v_payment.id AND status IN ('processed', 'pending');

  IF v_total_refunded >= v_payment.amount THEN
    v_next_pay_status := 'refunded';
    v_next_refund_status := 'full';
  ELSIF v_total_refunded > 0 THEN
    v_next_pay_status := 'partially_refunded';
    v_next_refund_status := 'partial';
  ELSE
    v_next_pay_status := v_payment.status;
    v_next_refund_status := 'none';
  END IF;

  UPDATE public.payments
  SET refunded_amount = v_total_refunded,
      refund_status = v_next_refund_status,
      status = v_next_pay_status
  WHERE id = v_payment.id;

  IF v_order.id IS NOT NULL THEN
    UPDATE public.orders
    SET payment_status = v_next_pay_status,
        order_status = CASE WHEN v_next_refund_status = 'full' THEN 'refunded'::public.order_status ELSE v_order.order_status END
    WHERE id = v_order.id;

    INSERT INTO public.notifications (recipient_user_id, title, message, notification_type, entity_type, entity_id)
    VALUES (
      NULL,
      format('Refund %s — %s', initcap(COALESCE(p_refund_status, 'processed')), v_order.order_number),
      format('Refund of ₹%s recorded for order %s (%s).', to_char(v_refund_amt, 'FM999999990.00'), v_order.order_number, trim(p_razorpay_refund_id)),
      'payment', 'orders', v_order.id
    );

    IF v_payment.user_id IS NOT NULL THEN
      INSERT INTO public.notifications (recipient_user_id, title, message, notification_type, entity_type, entity_id)
      VALUES (
        v_payment.user_id,
        format('Refund Update — %s', v_order.order_number),
        format('A refund of ₹%s for order %s is %s (Ref: %s).', to_char(v_refund_amt, 'FM999999990.00'), v_order.order_number, COALESCE(p_refund_status, 'processed'), trim(p_razorpay_refund_id)),
        'payment', 'orders', v_order.id
      );
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'payment_id', v_payment.id,
    'refunded_amount', v_total_refunded,
    'refund_status', v_next_refund_status,
    'payment_status', v_next_pay_status::text
  );
END;
$$;

-- Atomically claim single confirmation email send across concurrent verify + webhook callbacks
CREATE OR REPLACE FUNCTION public.claim_order_confirmation_email(p_order_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_updated_id UUID;
BEGIN
  UPDATE public.payments
  SET confirmation_email_sent_at = now()
  WHERE id = (
    SELECT id FROM public.payments
    WHERE order_id = p_order_id
      AND status = 'paid'
      AND confirmation_email_sent_at IS NULL
    ORDER BY created_at DESC
    LIMIT 1
  )
  RETURNING id INTO v_updated_id;

  RETURN v_updated_id IS NOT NULL;
END;
$$;

-- Restrict trusted server-only payment RPCs strictly to service_role
REVOKE ALL ON FUNCTION public.confirm_verified_razorpay_payment(TEXT, TEXT, BIGINT, TEXT, TEXT, TEXT, UUID, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_verified_razorpay_payment(TEXT, TEXT, BIGINT, TEXT, TEXT, TEXT, UUID, JSONB) TO service_role;

REVOKE ALL ON FUNCTION public.record_failed_razorpay_payment(TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_failed_razorpay_payment(TEXT, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.record_razorpay_refund(TEXT, TEXT, BIGINT, TEXT, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_razorpay_refund(TEXT, TEXT, BIGINT, TEXT, TEXT, UUID) TO service_role;

REVOKE ALL ON FUNCTION public.claim_order_confirmation_email(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_order_confirmation_email(UUID) TO service_role;
