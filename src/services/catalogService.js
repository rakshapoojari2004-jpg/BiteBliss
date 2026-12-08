import { requireSupabase } from './supabaseClient';
import { logAdminAction } from './authService';
import { updatePublicStorefrontCache } from './storefrontService';

// ---- CATEGORIES ----
export async function fetchCategories() {
  const client = requireSupabase();
  const { data, error } = await client
    .from('categories')
    .select('*')
    .order('display_order', { ascending: true })
    .order('name', { ascending: true });
  if (error) throw error;
  const rows = data || [];
  updatePublicStorefrontCache({ categories: rows.filter((c) => c.is_active !== false) });
  return rows;
}

export async function saveCategory(payload, existingId = null) {
  const client = requireSupabase();
  if (existingId) {
    const { data, error } = await client
      .from('categories')
      .update(payload)
      .eq('id', existingId)
      .select()
      .single();
    if (error) throw error;
    await logAdminAction({ action: 'category.updated', entityType: 'categories', entityId: data.id, after: data });
    return data;
  }
  const { data, error } = await client.from('categories').insert(payload).select().single();
  if (error) throw error;
  await logAdminAction({ action: 'category.created', entityType: 'categories', entityId: data.id, after: data });
  return data;
}

export async function deleteCategorySafe(id) {
  const client = requireSupabase();
  const [{ count: prodCount }, { count: childCount }] = await Promise.all([
    client.from('products').select('id', { count: 'exact', head: true }).or(`category_id.eq.${id},subcategory_id.eq.${id}`),
    client.from('categories').select('id', { count: 'exact', head: true }).eq('parent_id', id),
  ]);
  if ((prodCount || 0) > 0 || (childCount || 0) > 0) {
    throw new Error('Cannot delete category because products or subcategories reference it. Deactivate it instead.');
  }
  const { error } = await client.from('categories').delete().eq('id', id);
  if (error) throw error;
  await logAdminAction({ action: 'category.deleted', entityType: 'categories', entityId: id });
}

// ---- SUPPLIERS ----
export async function fetchSuppliers() {
  const client = requireSupabase();
  const { data, error } = await client.from('suppliers').select('*').order('name', { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function saveSupplier(payload, existingId = null) {
  const client = requireSupabase();
  if (existingId) {
    const { data, error } = await client.from('suppliers').update(payload).eq('id', existingId).select().single();
    if (error) throw error;
    await logAdminAction({ action: 'supplier.updated', entityType: 'suppliers', entityId: data.id, after: data });
    return data;
  }
  const { data, error } = await client.from('suppliers').insert(payload).select().single();
  if (error) throw error;
  await logAdminAction({ action: 'supplier.created', entityType: 'suppliers', entityId: data.id, after: data });
  return data;
}

// ---- PRODUCTS ----
export async function fetchProducts() {
  const client = requireSupabase();
  const { data, error } = await client
    .from('products')
    .select(`
      *,
      category:categories!products_category_id_fkey(id, name, slug),
      subcategory:categories!products_subcategory_id_fkey(id, name, slug),
      supplier:suppliers(id, name),
      product_images(id, image_url, alt_text, is_primary, display_order),
      product_variants(id, variant_name, weight_label, weight_grams, flavour, is_eggless, price_adjustment, selling_price_override, is_available, is_active, display_order),
      inventory_items(id, variant_id, stock_quantity, reserved_quantity, available_quantity, low_stock_threshold, track_inventory, allow_backorder)
    `)
    .order('created_at', { ascending: false });
  if (error) throw error;
  const rows = data || [];
  updatePublicStorefrontCache({ products: rows.filter((p) => p.is_active !== false) });
  return rows;
}

export async function fetchProductById(id) {
  const client = requireSupabase();
  const { data, error } = await client
    .from('products')
    .select(`
      *,
      product_images(*),
      product_variants(*),
      product_customization_options(*)
    `)
    .eq('id', id)
    .single();
  if (error) throw error;
  if (data?.product_images) {
    data.product_images.sort((a, b) => a.display_order - b.display_order);
  }
  if (data?.product_variants) {
    data.product_variants.sort((a, b) => a.display_order - b.display_order);
  }
  if (data?.product_customization_options) {
    data.product_customization_options.sort((a, b) => a.display_order - b.display_order);
  }
  return data;
}

export async function saveProduct(payload, existingId = null) {
  const client = requireSupabase();
  const performWrite = async (dataPayload) =>
    existingId
      ? client.from('products').update(dataPayload).eq('id', existingId).select().single()
      : client.from('products').insert(dataPayload).select().single();

  let { data, error } = await performWrite(payload);
  if (error && (String(error.code || '') === 'PGRST204' || String(error.code || '') === '42703')) {
    const trimmed = { ...payload };
    delete trimmed.hsn_code;
    const retry = await performWrite(trimmed);
    data = retry.data;
    error = retry.error;
  }
  if (error) throw error;

  await logAdminAction({
    action: existingId ? 'product.updated' : 'product.created',
    entityType: 'products',
    entityId: data.id,
    after: { name: data.name, selling_price: data.selling_price, is_active: data.is_active },
  });
  return data;
}

export async function toggleProductActive(id, isActive) {
  const client = requireSupabase();
  const { data, error } = await client.from('products').update({ is_active: isActive }).eq('id', id).select().single();
  if (error) throw error;
  await logAdminAction({
    action: isActive ? 'product.activated' : 'product.deactivated',
    entityType: 'products',
    entityId: id,
    after: { is_active: isActive },
  });
  return data;
}

// ---- PRODUCT IMAGES ----
export async function addProductImage(payload) {
  const client = requireSupabase();
  const { data, error } = await client.from('product_images').insert(payload).select().single();
  if (error) throw error;
  return data;
}

export async function updateProductImageMeta(id, payload) {
  const client = requireSupabase();
  const { data, error } = await client.from('product_images').update(payload).eq('id', id).select().single();
  if (error) throw error;
  return data;
}

export async function setPrimaryProductImage(productId, imageId) {
  const client = requireSupabase();
  const { error } = await client.rpc('admin_set_primary_product_image', {
    p_product_id: productId,
    p_image_id: imageId,
  });
  if (error) throw error;
}

export async function deleteProductImage(id) {
  const client = requireSupabase();
  const { error } = await client.from('product_images').delete().eq('id', id);
  if (error) throw error;
}

// ---- VARIANTS & CUSTOMIZATIONS ----
export async function saveProductVariant(payload, existingId = null) {
  const client = requireSupabase();
  if (existingId) {
    const { data, error } = await client.from('product_variants').update(payload).eq('id', existingId).select().single();
    if (error) throw error;
    return data;
  }
  const { data, error } = await client.from('product_variants').insert(payload).select().single();
  if (error) throw error;
  return data;
}

export async function deleteProductVariant(id) {
  const client = requireSupabase();
  const { error } = await client.from('product_variants').delete().eq('id', id);
  if (error) throw error;
}

export async function saveCustomizationOption(payload, existingId = null) {
  const client = requireSupabase();
  if (existingId) {
    const { data, error } = await client
      .from('product_customization_options')
      .update(payload)
      .eq('id', existingId)
      .select()
      .single();
    if (error) throw error;
    return data;
  }
  const { data, error } = await client.from('product_customization_options').insert(payload).select().single();
  if (error) throw error;
  return data;
}

export async function deleteCustomizationOption(id) {
  const client = requireSupabase();
  const { error } = await client.from('product_customization_options').delete().eq('id', id);
  if (error) throw error;
}
