import { requireSupabase } from './supabaseClient';
import { isMissingDatabaseObjectError } from '../utils/formatters';
import { fetchOrderPayments } from './paymentService';
import {
  cancelDemoOrderRecord,
  findDemoOrderById,
  findDemoOrderRecord,
  listDemoOrderRecords,
} from './checkoutService';

const DEMO_ADDR_PREFIX = 'bb_demo_addresses_v1_';

function readLocalAddresses(userKey) {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(`${DEMO_ADDR_PREFIX}${userKey || 'guest'}`) : null;
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalAddresses(userKey, list) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(`${DEMO_ADDR_PREFIX}${userKey || 'guest'}`, JSON.stringify(list));
    }
  } catch {
    // Ignore storage errors
  }
}

function wrapMissingPhase2Rpc(err, featureLabel) {
  if (isMissingDatabaseObjectError(err)) {
    const wrapped = new Error(
      `${featureLabel} requires running database_phase2_migration.sql in Supabase Dashboard → SQL Editor.`
    );
    wrapped.isMissingMigration = true;
    return wrapped;
  }
  return err;
}

// ---- CUSTOMER PROFILE ----
export async function fetchMyCustomerRecord() {
  const client = requireSupabase();
  const { data, error } = await client.rpc('ensure_customer_profile');
  if (error) throw wrapMissingPhase2Rpc(error, 'Customer profile initialization');
  return data;
}

export async function updateMyCustomerProfile({ fullName, phone, profileId, customerId }) {
  const client = requireSupabase();
  const profRes = await client
    .from('profiles')
    .update({ full_name: fullName, phone: phone || null })
    .eq('id', profileId)
    .select()
    .maybeSingle();

  if (profRes.error) throw profRes.error;

  if (customerId) {
    const custRes = await client
      .from('customers')
      .update({ full_name: fullName, phone: phone || null })
      .eq('id', customerId)
      .select()
      .maybeSingle();
    if (custRes.error && String(custRes.error.code || '') !== '42501') {
      throw custRes.error;
    }
    if (custRes.data) return custRes.data;
  }

  return profRes.data || { id: profileId, full_name: fullName, phone: phone || null };
}

// ---- ADDRESSES ----
export async function fetchMyAddresses(customerId, userId = null) {
  if (!customerId) {
    return readLocalAddresses(userId);
  }
  const client = requireSupabase();
  const { data, error } = await client
    .from('customer_addresses')
    .select('*')
    .eq('customer_id', customerId)
    .order('is_default', { ascending: false })
    .order('created_at', { ascending: false });
  if (error) {
    if (String(error.code || '') === '42501') {
      return readLocalAddresses(userId);
    }
    throw error;
  }
  return data || [];
}

export async function saveMyAddress(customerId, payload, existingId = null, userId = null) {
  if (!customerId || String(existingId || '').startsWith('local-addr-')) {
    const key = userId || customerId || 'guest';
    let list = readLocalAddresses(key);
    if (payload.is_default) {
      list = list.map((a) => ({ ...a, is_default: false }));
    }
    const nowIso = new Date().toISOString();
    const saved = existingId
      ? { ...list.find((a) => a.id === existingId), ...payload, id: existingId, updated_at: nowIso }
      : { ...payload, id: `local-addr-${Date.now()}`, created_at: nowIso, updated_at: nowIso };
    const next = existingId
      ? list.map((a) => (a.id === existingId ? saved : a))
      : [saved, ...list];
    next.sort((a, b) => Number(Boolean(b.is_default)) - Number(Boolean(a.is_default)));
    writeLocalAddresses(key, next);
    return saved;
  }

  const client = requireSupabase();
  if (existingId) {
    const { data, error } = await client
      .from('customer_addresses')
      .update(payload)
      .eq('id', existingId)
      .eq('customer_id', customerId)
      .select()
      .single();
    if (error) throw error;
    return data;
  }
  const { data, error } = await client
    .from('customer_addresses')
    .insert({ ...payload, customer_id: customerId })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function deleteMyAddress(customerId, addressId, userId = null) {
  if (!customerId || String(addressId || '').startsWith('local-addr-')) {
    const key = userId || customerId || 'guest';
    const next = readLocalAddresses(key).filter((a) => a.id !== addressId);
    writeLocalAddresses(key, next);
    return;
  }
  const client = requireSupabase();
  const { error } = await client
    .from('customer_addresses')
    .delete()
    .eq('id', addressId)
    .eq('customer_id', customerId);
  if (error) throw error;
}

// ---- CART PERSISTENCE ----
export async function getOrCreateDbCart(customerId) {
  const client = requireSupabase();
  const { data: existing, error: fetchErr } = await client
    .from('carts')
    .select('id')
    .eq('customer_id', customerId)
    .maybeSingle();
  if (fetchErr) throw fetchErr;
  if (existing) return existing;

  const { data: created, error: createErr } = await client
    .from('carts')
    .insert({ customer_id: customerId })
    .select('id')
    .single();
  if (createErr) throw createErr;
  return created;
}

export async function fetchDbCartItems(customerId) {
  const client = requireSupabase();
  const cart = await getOrCreateDbCart(customerId);
  const { data, error } = await client
    .from('cart_items')
    .select(`
      id, cart_id, product_id, variant_id, customization_json, customization_hash, quantity, created_at,
      product:products(
        id, category_id, name, slug, sku, selling_price, mrp, discount_type, discount_value, discount_start_at, discount_end_at, discount_active,
        tax_configuration_id, is_active, is_customizable, supports_eggless, supports_photo_cake,
        product_images(id, image_url, alt_text, is_primary, display_order),
        product_variants(id, variant_name, weight_label, flavour, is_eggless, price_adjustment, selling_price_override, is_available, is_active),
        inventory_items(id, variant_id, track_inventory, available_quantity, low_stock_threshold, allow_backorder),
        product_customization_options(*)
      )
    `)
    .eq('cart_id', cart.id)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return { cartId: cart.id, items: data || [] };
}

export async function upsertDbCartItem({ cartId, productId, variantId = null, customizations = [], customizationHash = '', quantity }) {
  const client = requireSupabase();
  let matchQuery = client
    .from('cart_items')
    .select('id, quantity')
    .eq('cart_id', cartId)
    .eq('product_id', productId)
    .eq('customization_hash', customizationHash);
  matchQuery = variantId ? matchQuery.eq('variant_id', variantId) : matchQuery.is('variant_id', null);
  const { data: exactMatch } = await matchQuery.maybeSingle();

  if (exactMatch) {
    const { error } = await client
      .from('cart_items')
      .update({ quantity: exactMatch.quantity + quantity, customization_json: customizations })
      .eq('id', exactMatch.id);
    if (error) throw error;
    return exactMatch.id;
  }

  const { data: inserted, error: insErr } = await client
    .from('cart_items')
    .insert({
      cart_id: cartId,
      product_id: productId,
      variant_id: variantId || null,
      customization_json: customizations,
      customization_hash: customizationHash,
      quantity,
    })
    .select('id')
    .single();
  if (insErr) throw insErr;
  return inserted.id;
}

export async function updateDbCartItemQuantity(cartItemId, quantity) {
  const client = requireSupabase();
  if (quantity <= 0) {
    const { error } = await client.from('cart_items').delete().eq('id', cartItemId);
    if (error) throw error;
    return;
  }
  const { error } = await client.from('cart_items').update({ quantity }).eq('id', cartItemId);
  if (error) throw error;
}

export async function updateDbCartItemVariant(cartItemId, variantId) {
  const client = requireSupabase();
  const { error } = await client.from('cart_items').update({ variant_id: variantId || null }).eq('id', cartItemId);
  if (error) throw error;
}

export async function updateDbCartItemCustomizations({
  cartId,
  cartItemId,
  productId,
  variantId = null,
  customizations = [],
  customizationHash = '',
  quantity = 1,
}) {
  const client = requireSupabase();
  let matchQuery = client
    .from('cart_items')
    .select('id, quantity')
    .eq('cart_id', cartId)
    .eq('product_id', productId)
    .eq('customization_hash', customizationHash)
    .neq('id', cartItemId);
  matchQuery = variantId ? matchQuery.eq('variant_id', variantId) : matchQuery.is('variant_id', null);
  const { data: collision } = await matchQuery.maybeSingle();

  if (collision) {
    const { error: updErr } = await client
      .from('cart_items')
      .update({ quantity: collision.quantity + Number(quantity || 1), customization_json: customizations })
      .eq('id', collision.id);
    if (updErr) throw updErr;
    const { error: delErr } = await client.from('cart_items').delete().eq('id', cartItemId);
    if (delErr) throw delErr;
    return collision.id;
  }

  const { error } = await client
    .from('cart_items')
    .update({ customization_json: customizations, customization_hash: customizationHash })
    .eq('id', cartItemId);
  if (error) throw error;
  return cartItemId;
}

export async function removeDbCartItem(cartItemId) {
  const client = requireSupabase();
  const { error } = await client.from('cart_items').delete().eq('id', cartItemId);
  if (error) throw error;
}

export async function clearDbCart(cartId) {
  const client = requireSupabase();
  const { error } = await client.from('cart_items').delete().eq('cart_id', cartId);
  if (error) throw error;
}

// ---- WISHLIST ----
export async function fetchDbWishlist(customerId) {
  const client = requireSupabase();
  const { data, error } = await client
    .from('wishlists')
    .select(`
      id, product_id, created_at,
      product:products(
        id, name, slug, selling_price, mrp, discount_type, discount_value, discount_start_at, discount_end_at, discount_active, is_active,
        product_images(id, image_url, alt_text, is_primary, display_order),
        product_variants(id, variant_name, price_adjustment, selling_price_override, is_available, is_active),
        inventory_items(id, variant_id, track_inventory, available_quantity, low_stock_threshold, allow_backorder)
      )
    `)
    .eq('customer_id', customerId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function addDbWishlistItem(customerId, productId) {
  const client = requireSupabase();
  const { error } = await client
    .from('wishlists')
    .upsert({ customer_id: customerId, product_id: productId }, { onConflict: 'customer_id,product_id' });
  if (error) throw error;
}

export async function removeDbWishlistItem(customerId, productId) {
  const client = requireSupabase();
  const { error } = await client
    .from('wishlists')
    .delete()
    .eq('customer_id', customerId)
    .eq('product_id', productId);
  if (error) throw error;
}

// ---- ORDERS & TRACKING ----
export async function fetchMyOrders(customerOrOpts) {
  const opts =
    typeof customerOrOpts === 'string'
      ? { customerId: customerOrOpts }
      : customerOrOpts || {};
  const { customerId = null, userEmail = null, userId = null } = opts;

  const client = requireSupabase();
  let dbOrders = [];

  if (customerId || userEmail) {
    let query = client
      .from('orders')
      .select(`
        *,
        delivery_zone:delivery_zones(zone_name, city),
        delivery_slot:delivery_slots(slot_label),
        order_items(id, product_name_snapshot, quantity, line_total, variant_snapshot)
      `)
      .order('created_at', { ascending: false });

    if (customerId && userEmail) {
      query = query.or(`customer_id.eq.${customerId},customer_email_snapshot.ilike.${userEmail}`);
    } else if (customerId) {
      query = query.eq('customer_id', customerId);
    } else if (userEmail) {
      query = query.ilike('customer_email_snapshot', userEmail);
    }

    const { data, error } = await query;
    if (error) {
      if (String(error.code || '') !== '42501' && !isMissingDatabaseObjectError(error)) {
        throw error;
      }
    } else {
      dbOrders = data || [];
    }
  }

  const demoOrders = listDemoOrderRecords({ userId, userEmail });
  const merged = [...dbOrders];
  for (const d of demoOrders) {
    if (!merged.some((o) => o.id === d.id || o.order_number === d.order_number)) {
      merged.push(d);
    }
  }
  merged.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  return merged;
}

export async function fetchMyOrderDetail(orderId, customerOrOpts) {
  const localMatch = findDemoOrderById(orderId);
  if (localMatch) return localMatch;

  const opts =
    typeof customerOrOpts === 'string'
      ? { customerId: customerOrOpts }
      : customerOrOpts || {};
  const { customerId = null } = opts;

  const client = requireSupabase();
  let query = client
    .from('orders')
    .select(`
      *,
      delivery_zone:delivery_zones(zone_name, city),
      delivery_slot:delivery_slots(slot_label, start_time, end_time),
      order_items(*),
      order_status_history(*),
      invoices(*, invoice_items(*))
    `)
    .eq('id', orderId);

  if (customerId) {
    query = query.eq('customer_id', customerId);
  }

  const { data, error } = await query.maybeSingle();
  if (error) {
    if (String(error.code || '') === '42501') return null;
    throw error;
  }
  if (data?.order_status_history) {
    data.order_status_history.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }
  if (!data) return null;
  const payments = await fetchOrderPayments(orderId).catch(() => []);
  return { ...data, payments };
}

export async function cancelMyOrder(orderId, reason = 'Cancelled by customer') {
  if (String(orderId || '').startsWith('demo-')) {
    const updated = cancelDemoOrderRecord(orderId, reason);
    if (!updated) throw new Error('Demo order could not be found.');
    return updated;
  }

  const client = requireSupabase();
  const { data, error } = await client.rpc('request_customer_order_cancellation', {
    p_order_id: orderId,
    p_reason: reason,
  });
  if (error) {
    if (isMissingDatabaseObjectError(error)) {
      const fb = await client.rpc('admin_update_order_status', {
        p_order_id: orderId,
        p_new_status: 'cancelled',
        p_note: reason,
      });
      if (!fb.error) return fb.data;
    }
    throw wrapMissingPhase2Rpc(error, 'Order cancellation');
  }
  return data;
}

export async function fetchGuestOrderReceipt(orderNumber, lookupToken) {
  const demoMatch = findDemoOrderRecord(orderNumber, lookupToken);
  if (demoMatch) return demoMatch;

  const client = requireSupabase();
  const { data, error } = await client.rpc('get_guest_order_receipt', {
    p_order_number: orderNumber,
    p_lookup_token: lookupToken,
  });
  if (error) throw wrapMissingPhase2Rpc(error, 'Guest order tracking');
  return data;
}
