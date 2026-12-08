import { requireSupabase } from './supabaseClient';

export async function fetchInventoryItems() {
  const client = requireSupabase();
  const { data, error } = await client
    .from('inventory_items')
    .select(`
      *,
      product:products(id, name, sku, is_active),
      variant:product_variants(id, variant_name, sku)
    `)
    .order('updated_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function createInventoryItem(payload) {
  const client = requireSupabase();
  const { data, error } = await client
    .from('inventory_items')
    .insert({
      product_id: payload.product_id,
      variant_id: payload.variant_id || null,
      track_inventory: payload.track_inventory ?? true,
      stock_quantity: 0,
      low_stock_threshold: Number(payload.low_stock_threshold ?? 5),
      allow_backorder: Boolean(payload.allow_backorder),
    })
    .select()
    .single();
  if (error) throw error;

  const initialQty = Number(payload.stock_quantity || 0);
  if (initialQty > 0) {
    const adjusted = await adjustInventoryStock({
      inventoryItemId: data.id,
      quantityDelta: initialQty,
      movementType: 'initial',
      reason: 'Initial inventory record setup',
    });
    return adjusted || data;
  }
  return data;
}

export async function updateInventoryConfig(id, { low_stock_threshold, track_inventory, allow_backorder }) {
  const client = requireSupabase();
  const { data, error } = await client
    .from('inventory_items')
    .update({ low_stock_threshold, track_inventory, allow_backorder })
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function adjustInventoryStock({ inventoryItemId, quantityDelta, movementType, reason }) {
  const client = requireSupabase();
  const { data, error } = await client.rpc('admin_adjust_inventory', {
    p_inventory_item_id: inventoryItemId,
    p_quantity_delta: Number(quantityDelta),
    p_movement_type: movementType,
    p_reason: reason,
  });
  if (error) throw error;
  return data;
}

export async function fetchInventoryMovements(inventoryItemId = null) {
  const client = requireSupabase();
  let query = client
    .from('inventory_movements')
    .select(`
      *,
      product:products(name, sku),
      variant:product_variants(variant_name),
      actor:profiles(full_name, email)
    `)
    .order('created_at', { ascending: false })
    .limit(100);
  if (inventoryItemId) {
    query = query.eq('inventory_item_id', inventoryItemId);
  }
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}
