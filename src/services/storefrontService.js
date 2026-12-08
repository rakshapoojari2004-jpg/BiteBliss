import { requireSupabase, isSupabaseConfigured } from './supabaseClient';
import { isMissingDatabaseObjectError } from '../utils/formatters';

const PUBLIC_PRODUCT_SELECT = `
  id, category_id, subcategory_id, name, slug, sku, short_description, description,
  selling_price, mrp, discount_type, discount_value, discount_start_at, discount_end_at, discount_active,
  tax_configuration_id, is_active, is_featured, is_bestseller, is_customizable, supports_eggless, supports_photo_cake,
  prep_time_hours, ingredients, allergens, storage_instructions, created_at,
  category:categories!products_category_id_fkey(id, name, slug),
  subcategory:categories!products_subcategory_id_fkey(id, name, slug),
  product_images(id, image_url, alt_text, display_order, is_primary),
  product_variants(id, variant_name, weight_label, weight_grams, flavour, is_eggless, price_adjustment, selling_price_override, is_available, is_active, display_order),
  inventory_items(id, variant_id, track_inventory, stock_quantity, reserved_quantity, available_quantity, low_stock_threshold, allow_backorder),
  tax_configuration:tax_configurations(id, name, tax_type, is_intra_state_default, effective_from, effective_to, is_active, tax_components(*)),
  product_reviews(id, rating, is_approved)
`;

export async function fetchPublicBusinessSettings() {
  if (!isSupabaseConfigured) return null;
  const client = requireSupabase();
  const { data, error } = await client
    .from('business_settings')
    .select(
      'store_name, brand_tagline, brand_description, logo_url, contact_email, contact_phone, business_address, city, state, postal_code, country, currency_code, currency_symbol, timezone, social_links, store_status, seo_title, seo_description, is_gst_registered, gstin, legal_business_name, fssai_number, pickup_enabled, pickup_address, pickup_instructions, default_cutoff_hours, coupons_stackable'
    )
    .eq('singleton_key', 'default')
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function fetchPublicCategories() {
  if (!isSupabaseConfigured) return [];
  const client = requireSupabase();
  const { data, error } = await client
    .from('categories')
    .select('id, parent_id, name, slug, description, image_url, display_order, is_active')
    .eq('is_active', true)
    .order('display_order', { ascending: true })
    .order('name', { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function fetchPublicCollections() {
  if (!isSupabaseConfigured) return [];
  const client = requireSupabase();
  const { data, error } = await client
    .from('collections')
    .select('id, name, slug, description, image_url, display_order, collection_products(product_id, display_order)')
    .eq('is_active', true)
    .order('display_order', { ascending: true });
  if (error) {
    // Gracefully return empty if Phase 2 collections migration has not been run yet
    if (isMissingDatabaseObjectError(error)) {
      return [];
    }
    throw error;
  }
  return data || [];
}

export async function fetchPublicBanners() {
  if (!isSupabaseConfigured) return [];
  const client = requireSupabase();
  const { data, error } = await client
    .from('banners')
    .select('*')
    .eq('is_active', true)
    .order('display_order', { ascending: true })
    .order('created_at', { ascending: false });
  if (error) throw error;

  const now = new Date();
  return (data || []).filter((b) => {
    if (b.start_at && new Date(b.start_at) > now) return false;
    if (b.end_at && new Date(b.end_at) < now) return false;
    return true;
  });
}

export async function fetchPublicProducts({
  featuredOnly = false,
  bestsellerOnly = false,
  limit = null,
} = {}) {
  if (!isSupabaseConfigured) return [];
  const client = requireSupabase();
  let query = client
    .from('products')
    .select(PUBLIC_PRODUCT_SELECT)
    .eq('is_active', true)
    .order('created_at', { ascending: false });

  if (featuredOnly) query = query.eq('is_featured', true);
  if (bestsellerOnly) query = query.eq('is_bestseller', true);
  if (limit) query = query.limit(limit);

  const { data, error } = await query;
  if (error) {
    // Fallback without product_reviews if Phase 2 migration hasn't been executed yet
    if (error.message?.includes('product_reviews') || isMissingDatabaseObjectError(error)) {
      const fallbackSelect = PUBLIC_PRODUCT_SELECT.replace(',\n  product_reviews(id, rating, is_approved)', '');
      let fbQuery = client.from('products').select(fallbackSelect).eq('is_active', true).order('created_at', { ascending: false });
      if (featuredOnly) fbQuery = fbQuery.eq('is_featured', true);
      if (bestsellerOnly) fbQuery = fbQuery.eq('is_bestseller', true);
      if (limit) fbQuery = fbQuery.limit(limit);
      const fb = await fbQuery;
      if (fb.error) throw fb.error;
      return fb.data || [];
    }
    throw error;
  }
  return data || [];
}

export async function fetchPublicProductBySlug(slug) {
  if (!isSupabaseConfigured) return null;
  const client = requireSupabase();
  const detailSelect = `
    ${PUBLIC_PRODUCT_SELECT},
    product_customization_options(*)
  `;
  let { data, error } = await client
    .from('products')
    .select(detailSelect)
    .eq('slug', slug)
    .eq('is_active', true)
    .maybeSingle();

  if (error && (error.message?.includes('product_reviews') || isMissingDatabaseObjectError(error))) {
    const fallbackSelect = `
      ${PUBLIC_PRODUCT_SELECT.replace(',\n  product_reviews(id, rating, is_approved)', '')},
      product_customization_options(*)
    `;
    const fb = await client
      .from('products')
      .select(fallbackSelect)
      .eq('slug', slug)
      .eq('is_active', true)
      .maybeSingle();
    data = fb.data;
    error = fb.error;
  }

  if (error) throw error;
  if (!data) return null;

  data.product_images = (data.product_images || []).sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));
  data.product_variants = (data.product_variants || [])
    .filter((v) => v.is_active !== false)
    .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));
  data.product_customization_options = (data.product_customization_options || [])
    .filter((o) => o.is_active !== false)
    .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));
  return data;
}

const DEMO_REVIEWS_KEY = 'bb_demo_reviews_v1';
const DEMO_NEWSLETTER_KEY = 'bb_demo_newsletter_v1';

function readLocalList(key) {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalList(key, list) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, JSON.stringify(list));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchProductReviews(productId) {
  const localAll = readLocalList(DEMO_REVIEWS_KEY);
  const localFiltered = productId ? localAll.filter((r) => r.product_id === productId) : localAll.slice(0, 12);

  if (!isSupabaseConfigured) return localFiltered;
  const client = requireSupabase();
  let query = client
    .from('product_reviews')
    .select('id, product_id, customer_id, rating, title, comment, reviewer_name, is_verified_purchase, created_at, product:products(name, slug)')
    .eq('is_approved', true)
    .order('created_at', { ascending: false });

  if (productId) {
    query = query.eq('product_id', productId);
  } else {
    query = query.limit(12);
  }

  const { data, error } = await query;
  if (error) {
    if (isMissingDatabaseObjectError(error)) {
      return localFiltered;
    }
    throw error;
  }

  const merged = [...(data || [])];
  for (const lr of localFiltered) {
    if (!merged.some((r) => r.id === lr.id)) {
      merged.push(lr);
    }
  }
  merged.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  return productId ? merged : merged.slice(0, 12);
}

export async function submitProductReview({
  productId,
  rating,
  title = '',
  comment,
  reviewerName = 'Verified Guest',
  productName = '',
  productSlug = '',
}) {
  const cleanComment = String(comment || '').trim();
  const cleanTitle = String(title || '').trim() || null;
  const numRating = Number(rating);

  if (numRating < 1 || numRating > 5) {
    throw new Error('Rating must be between 1 and 5.');
  }
  if (cleanComment.length < 3) {
    throw new Error('Please write at least 3 characters for your review.');
  }

  const client = requireSupabase();
  const { data, error } = await client.rpc('submit_product_review', {
    p_product_id: productId,
    p_rating: numRating,
    p_title: cleanTitle,
    p_comment: cleanComment,
  });
  if (error) {
    if (isMissingDatabaseObjectError(error) || String(error.code || '') === '42501') {
      const existing = readLocalList(DEMO_REVIEWS_KEY);
      const reviewer = String(reviewerName || '').trim() || 'Patisserie Guest';
      const nowIso = new Date().toISOString();
      const idx = existing.findIndex((r) => r.product_id === productId && r.reviewer_name === reviewer);
      const reviewRow = {
        id: idx >= 0 ? existing[idx].id : `demo-rev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        product_id: productId,
        customer_id: null,
        rating: numRating,
        title: cleanTitle,
        comment: cleanComment,
        reviewer_name: reviewer,
        is_verified_purchase: false,
        is_approved: true,
        created_at: nowIso,
        product: productName ? { name: productName, slug: productSlug } : null,
        isDemoReview: true,
      };
      if (idx >= 0) {
        existing[idx] = reviewRow;
      } else {
        existing.unshift(reviewRow);
      }
      writeLocalList(DEMO_REVIEWS_KEY, existing.slice(0, 100));
      return reviewRow;
    }
    throw error;
  }
  return data;
}

export async function fetchPublicDeliveryConfig() {
  if (!isSupabaseConfigured) return { zones: [], slots: [] };
  const client = requireSupabase();
  const [zonesRes, slotsRes] = await Promise.all([
    client.from('delivery_zones').select('*').eq('is_active', true).order('zone_name'),
    client.from('delivery_slots').select('*').eq('is_active', true).order('display_order').order('start_time'),
  ]);
  if (zonesRes.error) throw zonesRes.error;
  if (slotsRes.error) throw slotsRes.error;
  return {
    zones: zonesRes.data || [],
    slots: slotsRes.data || [],
  };
}

export async function fetchPublicOffers() {
  if (!isSupabaseConfigured) return { coupons: [], banners: [] };
  const client = requireSupabase();
  const nowIso = new Date().toISOString();

  const fetchCouponsSafe = async () => {
    const res = await client
      .from('coupons')
      .select('id, code, description, discount_type, discount_value, min_order_amount, max_discount_amount, valid_from, valid_until')
      .eq('is_active', true)
      .lte('valid_from', nowIso)
      .gte('valid_until', nowIso)
      .order('valid_until', { ascending: true });
    if (res.error) {
      if (isMissingDatabaseObjectError(res.error) || String(res.error.code || '') === '42501') {
        return [];
      }
      throw res.error;
    }
    return res.data || [];
  };

  const [couponsRes, bannersRes] = await Promise.allSettled([fetchCouponsSafe(), fetchPublicBanners()]);

  return {
    coupons: couponsRes.status === 'fulfilled' ? couponsRes.value : [],
    banners: bannersRes.status === 'fulfilled' ? bannersRes.value : [],
  };
}

export async function subscribeNewsletter(email) {
  const clean = email.trim().toLowerCase();
  const client = requireSupabase();
  const { error } = await client
    .from('newsletter_subscribers')
    .insert({ email: clean, consent_given: true });
  if (error) {
    if (isMissingDatabaseObjectError(error) || String(error.code || '') === '42501') {
      const existing = readLocalList(DEMO_NEWSLETTER_KEY);
      if (existing.includes(clean)) {
        return { alreadySubscribed: true, isLocalFallback: true };
      }
      writeLocalList(DEMO_NEWSLETTER_KEY, [clean, ...existing].slice(0, 100));
      return { alreadySubscribed: false, isLocalFallback: true };
    }
    if (error.code === '23505') {
      return { alreadySubscribed: true };
    }
    throw error;
  }
  return { alreadySubscribed: false };
}
