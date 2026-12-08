-- ============================================================================
-- Bite & Bliss — Public Storefront Read Access (Anonymous + Logged-In Shoppers)
-- Run once in Supabase Dashboard -> SQL Editor so `/` and `/shop` load all
-- active product images, category images, banners, and brand logo without login.
-- ============================================================================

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
