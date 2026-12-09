import { requireSupabase } from './supabaseClient';
import { ALLOWED_IMAGE_MIME_TYPES, validateImageFile } from '../utils/validators';
import { isMissingDatabaseObjectError, getTodayLocalDateString } from '../utils/formatters';
import { calculateGstDisplayBreakdown, computeVariantAndProductPricing, getProductAvailability, roundMoney } from '../utils/pricing';

export function buildRpcOrderItems(cartItems) {
  return (cartItems || []).map((item) => ({
    product_id: item.product_id,
    variant_id: item.variant_id || null,
    quantity: Number(item.quantity || 1),
    customizations: (item.customizations || []).map((c) => ({
      option_key: c.option_key,
      option_label: c.option_label,
      value: String(c.value ?? ''),
      storage_path: c.storage_path || null,
    })),
  }));
}

export async function buildEstimatedCheckoutPreview({
  items = [],
  fulfilmentType = 'delivery',
  postalCode = null,
  deliveryState = null,
  couponCode = null,
  deliveryZones = [],
  businessSettings = null,
  shippingTaxConfig = null,
} = {}) {
  if (!items || items.length === 0) {
    return {
      valid: false,
      isMigrationPending: true,
      errors: ['Your cart is empty.'],
      items: [],
      subtotal_amount: 0,
      discount_amount: 0,
      delivery_charge: 0,
      tax_applicable: false,
      tax_amount: 0,
      tax_breakdown: [],
      total_amount: 0,
    };
  }

  const errors = [];
  let subtotal = 0;

  const normalizedItems = items.map((item) => {
    const qty = Math.max(Number(item.quantity || 1), 1);
    let unitPrice = Number(item.unit_price || 0);
    if (item.product) {
      const customOpts = item.product.product_customization_options || [];
      const customExtra = (item.customizations || []).reduce((sum, c) => {
        const opt = customOpts.find((o) => o.option_key === c.option_key && o.is_active !== false);
        if (!opt) return sum;
        if (opt.field_type === 'boolean' && String(c.value) !== 'true') return sum;
        return sum + Number(opt.extra_price || 0);
      }, 0);
      unitPrice = computeVariantAndProductPricing(item.product, item.variant || null, customExtra).effectiveUnitPrice;
      const avail = getProductAvailability(item.product, item.variant || null);
      if (!avail.available) {
        errors.push(`"${item.product.name || item.name}" is currently unavailable (${avail.label}).`);
      }
    }
    const lineSubtotal = roundMoney(unitPrice * qty);
    subtotal = roundMoney(subtotal + lineSubtotal);
    return {
      product_id: item.product_id,
      variant_id: item.variant_id || null,
      name: item.product?.name || item.name || 'Item',
      variant_name: item.variant?.variant_name || item.variant_name || null,
      quantity: qty,
      unit_price: unitPrice,
      line_subtotal: lineSubtotal,
      tax_configuration: item.product?.tax_configuration || null,
    };
  });

  // Delivery calculation from loaded deliveryZones + businessSettings defaults
  let matchedZone = null;
  let deliveryCharge = 0;
  if (fulfilmentType === 'pickup') {
    if (businessSettings && !businessSettings.pickup_enabled) {
      errors.push('Customer pickup is currently unavailable.');
    }
    deliveryCharge = 0;
  } else if (businessSettings && businessSettings.delivery_enabled === false) {
    errors.push('Local delivery is currently disabled.');
  } else if (postalCode && String(postalCode).trim()) {
    const pin = String(postalCode).trim();
    matchedZone = (deliveryZones || []).find((z) => (z.postal_codes || []).includes(pin)) || null;
    if ((deliveryZones || []).length > 0 && !matchedZone) {
      errors.push(`Sorry, we do not deliver to postal code ${pin} yet.`);
    } else if (matchedZone) {
      if (subtotal < Number(matchedZone.min_order_amount || 0)) {
        errors.push(`Minimum order for ${matchedZone.zone_name} is ₹${Number(matchedZone.min_order_amount).toFixed(2)}.`);
      }
      if (matchedZone.free_delivery_above != null && subtotal >= Number(matchedZone.free_delivery_above)) {
        deliveryCharge = 0;
      } else {
        deliveryCharge = Number(matchedZone.delivery_charge || 0);
      }
    } else if (businessSettings) {
      const freeAbove = businessSettings.free_delivery_threshold;
      deliveryCharge =
        freeAbove != null && subtotal >= Number(freeAbove)
          ? 0
          : Number(businessSettings.default_delivery_charge || 0);
    }
  } else if (businessSettings) {
    const freeAbove = businessSettings.free_delivery_threshold;
    deliveryCharge =
      freeAbove != null && subtotal >= Number(freeAbove)
        ? 0
        : Number(businessSettings.default_delivery_charge || 0);
  }

  let discountAmount = 0;
  let couponRes = null;
  if (couponCode && String(couponCode).trim()) {
    const cleanCode = String(couponCode).trim().toUpperCase();
    try {
      const client = requireSupabase();
      if (typeof client?.from === 'function') {
        const { data: cp, error: cpErr } = await client
          .from('coupons')
          .select('*')
          .eq('code', cleanCode)
          .maybeSingle();
        if (!cpErr && cp && cp.is_active) {
          const now = new Date();
          if (cp.valid_from && new Date(cp.valid_from) > now) {
            errors.push('This coupon is not active yet.');
          } else if (cp.valid_until && new Date(cp.valid_until) < now) {
            errors.push('This coupon has expired.');
          } else if (subtotal < Number(cp.min_order_amount || 0)) {
            errors.push(`Minimum order amount of ₹${Number(cp.min_order_amount).toFixed(2)} is required for ${cleanCode}.`);
          } else {
            let calcDisc =
              cp.discount_type === 'percentage'
                ? roundMoney((subtotal * Number(cp.discount_value || 0)) / 100)
                : roundMoney(Number(cp.discount_value || 0));
            if (cp.max_discount_amount != null) {
              calcDisc = Math.min(calcDisc, Number(cp.max_discount_amount));
            }
            discountAmount = Math.min(calcDisc, subtotal);
            couponRes = {
              valid: true,
              coupon_id: cp.id,
              code: cp.code,
              discount_amount: discountAmount,
              message: 'Coupon applied successfully.',
            };
          }
        } else if (!cpErr) {
          errors.push('Coupon code is invalid or inactive.');
        } else {
          couponRes = {
            valid: false,
            message: 'Coupon validation requires Phase 2 SQL setup (database_phase2_migration.sql).',
          };
        }
      }
    } catch {
      couponRes = {
        valid: false,
        message: 'Coupon validation requires Phase 2 SQL setup (database_phase2_migration.sql).',
      };
    }
  }

  let taxAmount = 0;
  let shippingTaxAmount = 0;
  let exclusiveTaxAddition = 0;
  const taxBreakdownMap = new Map();
  let supplyType = 'none';
  if (businessSettings?.is_gst_registered && subtotal > 0) {
    const sellerState = businessSettings.registered_state || businessSettings.state || null;
    for (const line of normalizedItems) {
      const taxable = roundMoney((line.line_subtotal * Math.max(subtotal - discountAmount, 0)) / subtotal);
      const gst = calculateGstDisplayBreakdown(taxable, line.tax_configuration, true, {
        sellerState,
        buyerState: deliveryState,
      });
      if (gst.applicable) {
        supplyType = gst.supplyType || supplyType;
        taxAmount = roundMoney(taxAmount + gst.totalTax);
        exclusiveTaxAddition = roundMoney(exclusiveTaxAddition + gst.exclusiveAddition);
        for (const comp of gst.components) {
          const key = `${comp.component_type}-${comp.rate_percent}`;
          const existing = taxBreakdownMap.get(key) || {
            component_type: comp.component_type,
            rate_percent: comp.rate_percent,
            tax_amount: 0,
          };
          existing.tax_amount = roundMoney(existing.tax_amount + comp.tax_amount);
          taxBreakdownMap.set(key, existing);
        }
      }
    }

    const resolvedShippingTaxCfg = shippingTaxConfig || businessSettings?.shipping_tax_configuration || null;
    if (businessSettings?.shipping_taxable && deliveryCharge > 0 && resolvedShippingTaxCfg) {
      const shipGst = calculateGstDisplayBreakdown(deliveryCharge, resolvedShippingTaxCfg, true, {
        sellerState,
        buyerState: deliveryState,
        pricingMode: 'exclusive',
      });
      if (shipGst.applicable) {
        shippingTaxAmount = shipGst.totalTax;
        taxAmount = roundMoney(taxAmount + shippingTaxAmount);
        exclusiveTaxAddition = roundMoney(exclusiveTaxAddition + shippingTaxAmount);
        if (supplyType === 'none') {
          supplyType = shipGst.supplyType || supplyType;
        }
        for (const comp of shipGst.components) {
          const key = `Shipping ${comp.component_type}-${comp.rate_percent}`;
          const existing = taxBreakdownMap.get(key) || {
            component_type: `Shipping ${comp.component_type}`,
            rate_percent: comp.rate_percent,
            tax_amount: 0,
          };
          existing.tax_amount = roundMoney(existing.tax_amount + comp.tax_amount);
          taxBreakdownMap.set(key, existing);
        }
      }
    }
  }

  const totalAmount = roundMoney(Math.max(subtotal - discountAmount, 0) + deliveryCharge + exclusiveTaxAddition);

  return {
    valid: errors.length === 0,
    isMigrationPending: true,
    errors,
    items: normalizedItems,
    subtotal_amount: subtotal,
    discount_amount: discountAmount,
    coupon: couponRes,
    delivery_zone: matchedZone
      ? {
          id: matchedZone.id,
          zone_name: matchedZone.zone_name,
          city: matchedZone.city,
          delivery_charge: deliveryCharge,
          free_delivery_above: matchedZone.free_delivery_above,
          min_order_amount: matchedZone.min_order_amount,
        }
      : null,
    delivery_charge: deliveryCharge,
    shipping_tax_amount: shippingTaxAmount,
    supply_type: supplyType,
    tax_applicable: Boolean(businessSettings?.is_gst_registered) && taxAmount > 0,
    tax_amount: taxAmount,
    tax_breakdown: Array.from(taxBreakdownMap.values()),
    total_amount: totalAmount,
  };
}

export async function validateCouponForCart({
  code,
  subtotal,
  customerId = null,
  categoryIds = [],
  productIds = [],
}) {
  const client = requireSupabase();
  const { data, error } = await client.rpc('validate_coupon_for_cart', {
    p_code: code,
    p_subtotal: Number(subtotal || 0),
    p_customer_id: customerId || null,
    p_category_ids: categoryIds,
    p_product_ids: productIds,
  });
  if (error) {
    if (isMissingDatabaseObjectError(error)) {
      const wrapped = new Error('Coupon validation RPC is not installed yet. Run database_phase2_migration.sql in Supabase SQL Editor.');
      wrapped.isMissingMigration = true;
      throw wrapped;
    }
    throw error;
  }
  return data;
}

export async function previewCheckoutTotals({
  items,
  fulfilmentType = 'delivery',
  postalCode = null,
  deliveryState = null,
  couponCode = null,
  deliveryZones = [],
  businessSettings = null,
}) {
  const client = requireSupabase();
  let { data, error } = await client.rpc('preview_checkout_totals', {
    p_items: buildRpcOrderItems(items),
    p_fulfilment_type: fulfilmentType,
    p_postal_code: postalCode || null,
    p_coupon_code: couponCode || null,
    ...(deliveryState ? { p_delivery_state: deliveryState } : {}),
  });
  if (error && deliveryState && isMissingDatabaseObjectError(error)) {
    const fb = await client.rpc('preview_checkout_totals', {
      p_items: buildRpcOrderItems(items),
      p_fulfilment_type: fulfilmentType,
      p_postal_code: postalCode || null,
      p_coupon_code: couponCode || null,
    });
    data = fb.data;
    error = fb.error;
  }
  if (error) {
    if (isMissingDatabaseObjectError(error)) {
      return buildEstimatedCheckoutPreview({
        items,
        fulfilmentType,
        postalCode,
        deliveryState,
        couponCode,
        deliveryZones,
        businessSettings,
      });
    }
    throw error;
  }
  return data;
}

const DEMO_ORDERS_KEY = 'bb_demo_orders_v1';
const DEMO_CUSTOMERS_KEY = 'bb_demo_customers_v1';

function readStorageArray(key) {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeStorageArray(key, arr) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, JSON.stringify(arr));
    }
  } catch {
    // Ignore storage quota issues
  }
}

export function listAllDemoOrderRecords() {
  return readStorageArray(DEMO_ORDERS_KEY);
}

export function updateDemoOrderRecord(orderId, patch = {}) {
  const list = readStorageArray(DEMO_ORDERS_KEY);
  const idx = list.findIndex((o) => o.id === orderId || o.order_id === orderId);
  if (idx < 0) return null;

  const existing = list[idx];
  const nowIso = new Date().toISOString();
  const nextStatus = patch.order_status || existing.order_status;
  const statusChanged = Boolean(patch.order_status && patch.order_status !== existing.order_status);

  const history = statusChanged
    ? [
        {
          id: `demo-hist-${Date.now()}`,
          from_status: existing.order_status,
          to_status: nextStatus,
          note: patch.note || `Status updated to ${nextStatus}`,
          actor: patch.actor || { full_name: 'Operations Staff', email: '' },
          created_at: nowIso,
        },
        ...(existing.order_status_history || []),
      ]
    : existing.order_status_history || [];

  const updated = {
    ...existing,
    ...patch,
    order_status: nextStatus,
    order_status_history: history,
    updated_at: nowIso,
  };
  delete updated.note;
  delete updated.actor;

  list[idx] = updated;
  writeStorageArray(DEMO_ORDERS_KEY, list);
  return updated;
}

export function upsertDemoCustomerFromOrder({
  fullName,
  email = null,
  phone = null,
  userId = null,
  deliveryAddress = null,
} = {}) {
  const list = readStorageArray(DEMO_CUSTOMERS_KEY);
  const cleanEmail = email ? String(email).trim().toLowerCase() : null;
  const cleanPhone = phone ? String(phone).trim() : null;
  const cleanName = String(fullName || '').trim() || cleanEmail || 'Customer';
  const nowIso = new Date().toISOString();

  let idx = -1;
  if (cleanEmail) {
    idx = list.findIndex((c) => c.email && String(c.email).trim().toLowerCase() === cleanEmail);
  }
  if (idx < 0 && userId) {
    idx = list.findIndex((c) => c.profile_id && c.profile_id === userId);
  }
  if (idx < 0 && cleanPhone) {
    idx = list.findIndex((c) => c.phone && String(c.phone).trim() === cleanPhone);
  }

  const existing = idx >= 0 ? list[idx] : null;
  const addresses = [...(existing?.customer_addresses || [])];
  if (deliveryAddress?.address_line_1 && deliveryAddress?.postal_code) {
    const dupAddr = addresses.some(
      (a) =>
        a.address_line_1 === deliveryAddress.address_line_1 &&
        a.postal_code === deliveryAddress.postal_code
    );
    if (!dupAddr) {
      addresses.unshift({
        id: `demo-addr-${Date.now()}`,
        label: 'Home',
        recipient_name: deliveryAddress.recipient_name || cleanName,
        phone: deliveryAddress.phone || cleanPhone || '',
        address_line_1: deliveryAddress.address_line_1,
        address_line_2: deliveryAddress.address_line_2 || null,
        landmark: deliveryAddress.landmark || null,
        city: deliveryAddress.city || '',
        state: deliveryAddress.state || '',
        postal_code: deliveryAddress.postal_code,
        is_default: addresses.length === 0,
      });
    }
  }

  const record = {
    id: existing?.id || `demo-cust-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    profile_id: existing?.profile_id || userId || null,
    full_name: cleanName || existing?.full_name || 'Customer',
    email: cleanEmail || existing?.email || null,
    phone: cleanPhone || existing?.phone || null,
    is_active: existing ? existing.is_active !== false : true,
    notes: existing?.notes || null,
    customer_addresses: addresses,
    created_at: existing?.created_at || nowIso,
    updated_at: nowIso,
    isDemoCustomer: true,
  };

  if (idx >= 0) {
    list[idx] = record;
  } else {
    list.unshift(record);
  }
  writeStorageArray(DEMO_CUSTOMERS_KEY, list.slice(0, 100));
  return record;
}

export function listDemoCustomerRecords(search = '') {
  const customers = readStorageArray(DEMO_CUSTOMERS_KEY);
  const demoOrders = readStorageArray(DEMO_ORDERS_KEY);
  const cleanSearch = String(search || '').trim().toLowerCase();

  const hydrated = customers.map((c) => {
    const cEmail = c.email ? String(c.email).trim().toLowerCase() : null;
    const cPhone = c.phone ? String(c.phone).trim() : null;
    const matchedOrders = demoOrders.filter(
      (o) =>
        o.customer_id === c.id ||
        (cEmail && o.customer_email_snapshot && String(o.customer_email_snapshot).trim().toLowerCase() === cEmail) ||
        (cPhone && o.customer_phone_snapshot && String(o.customer_phone_snapshot).trim() === cPhone)
    );
    return {
      ...c,
      orders: matchedOrders.map((o) => ({
        id: o.id || o.order_id,
        order_number: o.order_number,
        order_status: o.order_status,
        payment_status: o.payment_status,
        total_amount: o.total_amount,
        created_at: o.created_at,
      })),
    };
  });

  if (!cleanSearch) return hydrated;
  return hydrated.filter((c) =>
    `${c.full_name || ''} ${c.email || ''} ${c.phone || ''}`.toLowerCase().includes(cleanSearch)
  );
}

export function findDemoCustomerById(customerId) {
  return listDemoCustomerRecords('').find((c) => c.id === customerId) || null;
}

export function updateDemoCustomerRecord(customerId, patch = {}) {
  const list = readStorageArray(DEMO_CUSTOMERS_KEY);
  const idx = list.findIndex((c) => c.id === customerId);
  if (idx < 0) return null;
  list[idx] = { ...list[idx], ...patch, updated_at: new Date().toISOString() };
  writeStorageArray(DEMO_CUSTOMERS_KEY, list);
  return list[idx];
}

function generateOrderNumber(prefix = 'BB') {
  const datePart = getTodayLocalDateString().replace(/-/g, '');
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase().padEnd(5, 'X');
  return `${prefix}-${datePart}-${rand}`;
}

export function saveDemoOrderRecord(record) {
  try {
    const raw = localStorage.getItem(DEMO_ORDERS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const next = [record, ...(Array.isArray(list) ? list : [])].slice(0, 25);
    localStorage.setItem(DEMO_ORDERS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota issues
  }
}

export function listDemoOrderRecords({ userId = null, userEmail = null } = {}) {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(DEMO_ORDERS_KEY) : null;
    const list = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) return [];
    const cleanEmail = userEmail ? String(userEmail).trim().toLowerCase() : null;
    return list.filter((o) => {
      if (userId && o.user_id && o.user_id === userId) return true;
      if (cleanEmail && o.customer_email_snapshot && String(o.customer_email_snapshot).trim().toLowerCase() === cleanEmail) {
        return true;
      }
      if (!o.user_id && !o.customer_email_snapshot) return true;
      if (!userId && !cleanEmail) return true;
      return false;
    });
  } catch {
    return [];
  }
}

export function findDemoOrderById(orderId) {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(DEMO_ORDERS_KEY) : null;
    const list = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) return null;
    return list.find((o) => o.id === orderId || o.order_id === orderId) || null;
  } catch {
    return null;
  }
}

export function cancelDemoOrderRecord(orderId, reason = 'Cancelled by customer') {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(DEMO_ORDERS_KEY) : null;
    const list = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) return null;
    const idx = list.findIndex((o) => o.id === orderId || o.order_id === orderId);
    if (idx < 0) return null;
    const nowIso = new Date().toISOString();
    const updated = {
      ...list[idx],
      order_status: 'cancelled',
      updated_at: nowIso,
      order_status_history: [
        {
          id: `demo-hist-${Date.now()}`,
          from_status: list[idx].order_status,
          to_status: 'cancelled',
          note: reason,
          created_at: nowIso,
        },
        ...(list[idx].order_status_history || []),
      ],
    };
    list[idx] = updated;
    localStorage.setItem(DEMO_ORDERS_KEY, JSON.stringify(list));
    return updated;
  } catch {
    return null;
  }
}

export function findDemoOrderRecord(orderNumber, lookupToken) {
  try {
    const raw = localStorage.getItem(DEMO_ORDERS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) return null;
    const cleanNum = String(orderNumber || '').trim().toUpperCase();
    const cleanTok = String(lookupToken || '').trim();
    return (
      list.find(
        (o) =>
          String(o.order_number || '').trim().toUpperCase() === cleanNum &&
          String(o.guest_lookup_token || '').trim() === cleanTok
      ) || null
    );
  } catch {
    return null;
  }
}

async function placeDirectPhase1Order(client, payload, preview, userId) {
  const safePreview =
    preview ||
    (await buildEstimatedCheckoutPreview({
      items: payload.items || [],
      fulfilmentType: payload.fulfilment_type || 'delivery',
      postalCode: payload.delivery_address?.postal_code || null,
      couponCode: payload.coupon_code || null,
    }));

  if (safePreview.errors?.length > 0) {
    throw new Error(safePreview.errors[0]);
  }

  let customerId = null;
  const cleanEmail = payload.customer_email ? String(payload.customer_email).trim().toLowerCase() : null;

  const linkCustomerRow = async (row) => {
    if (!row?.id) return null;
    const patch = {};
    if (payload.customer_name) patch.full_name = payload.customer_name;
    if (payload.customer_phone) patch.phone = payload.customer_phone;
    if (cleanEmail) patch.email = cleanEmail;
    if (userId && !row.profile_id) patch.profile_id = userId;
    if (Object.keys(patch).length > 0) {
      await client.from('customers').update(patch).eq('id', row.id).then(() => {});
    }
    return row.id;
  };

  if (userId) {
    const { data: existingCust } = await client
      .from('customers')
      .select('id, profile_id')
      .eq('profile_id', userId)
      .maybeSingle();
    if (existingCust?.id) {
      customerId = await linkCustomerRow(existingCust);
    }
  }

  // Same email must map to a single customer record (no duplicates)
  if (!customerId && cleanEmail) {
    const { data: emailMatches } = await client
      .from('customers')
      .select('id, profile_id, email')
      .ilike('email', cleanEmail)
      .limit(5);
    const exact = (emailMatches || []).find(
      (c) => String(c.email || '').trim().toLowerCase() === cleanEmail
    );
    if (exact) {
      customerId = await linkCustomerRow(exact);
    }
  }

  if (!customerId && payload.customer_phone) {
    const { data: phoneMatch } = await client
      .from('customers')
      .select('id, profile_id, phone')
      .eq('phone', String(payload.customer_phone).trim())
      .limit(1)
      .maybeSingle();
    if (phoneMatch) {
      customerId = await linkCustomerRow(phoneMatch);
    }
  }

  if (!customerId && (userId || cleanEmail || payload.customer_phone || payload.customer_name)) {
    const { data: createdCust } = await client
      .from('customers')
      .insert({
        profile_id: userId || null,
        full_name: payload.customer_name,
        email: cleanEmail,
        phone: payload.customer_phone || null,
      })
      .select('id')
      .maybeSingle();
    if (createdCust?.id) customerId = createdCust.id;
  }

  if (
    customerId &&
    (payload.fulfilment_type || 'delivery') === 'delivery' &&
    payload.delivery_address?.address_line_1 &&
    payload.delivery_address?.postal_code
  ) {
    try {
      const { data: existingAddrs } = await client
        .from('customer_addresses')
        .select('id, address_line_1, postal_code')
        .eq('customer_id', customerId);
      const hasAddr = (existingAddrs || []).some(
        (a) =>
          a.address_line_1 === payload.delivery_address.address_line_1 &&
          a.postal_code === payload.delivery_address.postal_code
      );
      if (!hasAddr) {
        await client.from('customer_addresses').insert({
          customer_id: customerId,
          label: 'Home',
          recipient_name: payload.delivery_address.recipient_name || payload.customer_name,
          phone: payload.delivery_address.phone || payload.customer_phone,
          address_line_1: payload.delivery_address.address_line_1,
          address_line_2: payload.delivery_address.address_line_2 || null,
          landmark: payload.delivery_address.landmark || null,
          city: payload.delivery_address.city || '',
          state: payload.delivery_address.state || '',
          postal_code: payload.delivery_address.postal_code,
          is_default: (existingAddrs || []).length === 0,
        });
      }
    } catch {
      // Ignore address sync errors when RLS restricts customer_addresses
    }
  }

  // Best-effort duplicate-order protection when idempotency_key column exists
  const idemKey = payload.idempotency_key ? String(payload.idempotency_key) : null;
  let idemSupported = false;
  if (idemKey) {
    try {
      const { data: dup, error: dupErr } = await client
        .from('orders')
        .select('id, order_number, guest_lookup_token, total_amount, order_status, payment_status, created_at')
        .eq('idempotency_key', idemKey)
        .maybeSingle();
      if (!dupErr) {
        idemSupported = true;
        if (dup) {
          return {
            order_id: dup.id,
            order_number: dup.order_number,
            guest_lookup_token: dup.guest_lookup_token || null,
            total_amount: dup.total_amount,
            order_status: dup.order_status,
            payment_status: dup.payment_status,
            created_at: dup.created_at,
            isDirectPhase1Order: true,
            duplicate: true,
          };
        }
      }
    } catch {
      idemSupported = false;
    }
  }

  const orderNumber = generateOrderNumber('BB');
  const isDemoPaid = payload.payment_method === 'razorpay' && Boolean(payload.demo_payment_reference);
  const paymentStatus =
    payload.payment_method === 'cod' ? 'cod_pending' : isDemoPaid ? 'paid' : 'pending';

  const { data: orderRow, error: orderErr } = await client
    .from('orders')
    .insert({
      order_number: orderNumber,
      customer_id: customerId,
      customer_name_snapshot: payload.customer_name,
      customer_email_snapshot: payload.customer_email || null,
      customer_phone_snapshot: payload.customer_phone || null,
      fulfilment_type: payload.fulfilment_type || 'delivery',
      delivery_address_snapshot:
        payload.fulfilment_type === 'pickup'
          ? { pickup_address: 'Store Pickup' }
          : payload.delivery_address || {},
      delivery_zone_id: safePreview.delivery_zone?.id || null,
      delivery_slot_id: payload.delivery_slot_id || null,
      scheduled_date: payload.scheduled_date || null,
      coupon_id: safePreview.coupon?.valid ? safePreview.coupon.coupon_id : null,
      coupon_code_snapshot: safePreview.coupon?.valid ? safePreview.coupon.code : null,
      subtotal_amount: Number(safePreview.subtotal_amount || 0),
      discount_amount: Number(safePreview.discount_amount || 0),
      delivery_charge: Number(safePreview.delivery_charge || 0),
      tax_amount: Number(safePreview.tax_amount || 0),
      total_amount: Number(safePreview.total_amount || 0),
      currency_code: 'INR',
      payment_method: payload.payment_method || 'cod',
      payment_status: paymentStatus,
      order_status: 'placed',
      customer_notes: payload.customer_notes || null,
      admin_notes: isDemoPaid
        ? `Demo online payment (${payload.demo_payment_channel || 'online'}): ${payload.demo_payment_reference}`
        : null,
      ...(idemSupported && idemKey ? { idempotency_key: idemKey } : {}),
    })
    .select()
    .single();

  if (orderErr) throw orderErr;

  const customByKey = new Map();
  (payload.items || []).forEach((it) => {
    const key = `${it.product_id}|${it.variant_id || ''}`;
    customByKey.set(
      key,
      (it.customizations || []).map((c) => ({
        option_key: c.option_key,
        option_label: c.option_label,
        value: String(c.value ?? ''),
        storage_path: c.storage_path || null,
      }))
    );
  });

  const lineRows = (safePreview.items || []).map((line) => ({
    order_id: orderRow.id,
    product_id: line.product_id,
    variant_id: line.variant_id || null,
    product_name_snapshot: line.name || 'Patisserie Item',
    variant_snapshot: line.variant_name ? { variant_name: line.variant_name } : {},
    customization_snapshot:
      customByKey.get(`${line.product_id}|${line.variant_id || ''}`) || [],
    quantity: Number(line.quantity || 1),
    unit_price: Number(line.unit_price || 0),
    discount_amount: 0,
    tax_amount: 0,
    tax_components_snapshot: [],
    line_total: Number(line.line_subtotal || 0),
  }));

  if (lineRows.length > 0) {
    const { error: itemsErr } = await client.from('order_items').insert(lineRows);
    if (itemsErr) throw itemsErr;
  }

  await client.from('order_status_history').insert({
    order_id: orderRow.id,
    from_status: null,
    to_status: 'placed',
    note: isDemoPaid
      ? `Order placed via storefront (Demo payment ref: ${payload.demo_payment_reference})`
      : 'Order placed via storefront',
    changed_by: userId || null,
  });

  try {
    await client.from('notifications').insert({
      recipient_user_id: null,
      title: `New Order ${orderRow.order_number}`,
      message: `${payload.customer_name} placed a ${payload.fulfilment_type || 'delivery'} order of ₹${Number(safePreview.total_amount || 0).toFixed(2)}.`,
      notification_type: 'order',
      entity_type: 'orders',
      entity_id: orderRow.id,
    });
  } catch {
    // Ignore notification RLS error if non-admin
  }

  return {
    order_id: orderRow.id,
    order_number: orderRow.order_number,
    guest_lookup_token: null,
    total_amount: orderRow.total_amount,
    order_status: orderRow.order_status,
    payment_status: orderRow.payment_status,
    payment_reference: payload.demo_payment_reference || null,
    created_at: orderRow.created_at,
    isDirectPhase1Order: true,
  };
}

export async function placeCustomerOrder(
  payload,
  { preview = null, userId = null, allowDemoFallback = false } = {}
) {
  const client = requireSupabase();
  const { data, error } = await client.rpc('place_customer_order', {
    p_payload: payload,
  });
  if (!error) {
    return {
      ...data,
      payment_reference: payload.demo_payment_reference || null,
    };
  }

  if (!isMissingDatabaseObjectError(error)) {
    throw error;
  }

  // Fallback 1: Live database insert when Phase 2 order RPC is not installed yet.
  // Runs for signed-in users and for guest checkouts that provide an email so the
  // order/customer records can be persisted whenever table RLS permits it.
  const hasDirectIdentity = Boolean(userId || (payload.customer_email && String(payload.customer_email).trim()));
  if (typeof client.from === 'function' && hasDirectIdentity) {
    try {
      return await placeDirectPhase1Order(client, payload, preview, userId);
    } catch (directErr) {
      if (!allowDemoFallback) {
        throw directErr;
      }
    }
  }

  if (!allowDemoFallback) {
    const wrapped = new Error(
      'Online order placement requires running database_phase2_migration.sql in Supabase Dashboard → SQL Editor.'
    );
    wrapped.isMissingMigration = true;
    throw wrapped;
  }

  // Fallback 2: Simulated Dummy Order & Dummy Payment confirmation stored locally for testing
  const demoCustomer = upsertDemoCustomerFromOrder({
    fullName: payload.customer_name,
    email: payload.customer_email || null,
    phone: payload.customer_phone || null,
    userId: userId || null,
    deliveryAddress: payload.fulfilment_type === 'delivery' ? payload.delivery_address : null,
  });

  const orderNumber = generateOrderNumber('BB-DEMO');
  const lookupToken = `DEMO-${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
  const isDemoPaid = payload.payment_method === 'razorpay' && Boolean(payload.demo_payment_reference);
  const paymentStatus =
    payload.payment_method === 'cod' ? 'cod_pending' : isDemoPaid ? 'paid' : 'pending';
  const nowIso = new Date().toISOString();
  const demoId = `demo-${Date.now()}`;

  const demoOrder = {
    id: demoId,
    order_id: demoId,
    customer_id: demoCustomer.id,
    user_id: userId || null,
    order_number: orderNumber,
    guest_lookup_token: lookupToken,
    fulfilment_type: payload.fulfilment_type || 'delivery',
    customer_name_snapshot: payload.customer_name,
    customer_email_snapshot: payload.customer_email || null,
    customer_phone_snapshot: payload.customer_phone,
    delivery_address_snapshot:
      payload.fulfilment_type === 'pickup'
        ? { pickup_address: 'Store Pickup' }
        : payload.delivery_address || null,
    scheduled_date: payload.scheduled_date || null,
    subtotal_amount: Number(preview?.subtotal_amount || 0),
    discount_amount: Number(preview?.discount_amount || 0),
    delivery_charge: Number(preview?.delivery_charge || 0),
    tax_amount: Number(preview?.tax_amount || 0),
    total_amount: Number(preview?.total_amount || 0),
    order_status: 'placed',
    payment_method: payload.payment_method || 'cod',
    payment_status: paymentStatus,
    payment_reference: payload.demo_payment_reference || null,
    created_at: nowIso,
    updated_at: nowIso,
    order_items: (preview?.items || []).map((i, idx) => ({
      id: `demo-item-${idx}`,
      product_name_snapshot: i.name || 'Item',
      quantity: Number(i.quantity || 1),
      unit_price: Number(i.unit_price || 0),
      variant_snapshot: i.variant_name ? { variant_name: i.variant_name } : {},
      line_total: i.line_subtotal ?? Number(i.unit_price || 0) * Number(i.quantity || 1),
    })),
    order_status_history: [
      {
        id: 'demo-hist-1',
        from_status: null,
        to_status: 'placed',
        note: isDemoPaid
          ? `Simulated demo order with dummy payment (${payload.demo_payment_reference})`
          : 'Simulated demo order (Cash on Delivery)',
        created_at: nowIso,
      },
    ],
    isDemoOrder: true,
  };

  saveDemoOrderRecord(demoOrder);
  return demoOrder;
}

export async function uploadCustomCakeImage(userId, file) {
  if (!userId) {
    throw new Error('Please sign in to upload a custom cake photo.');
  }
  const allowed = ALLOWED_IMAGE_MIME_TYPES.filter((t) => t !== 'image/avif');
  const validationError = validateImageFile(file, allowed);
  if (validationError) {
    throw new Error(validationError);
  }

  const client = requireSupabase();
  const safeExt = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '');
  const path = `${userId}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${safeExt}`;

  const { error: uploadError } = await client.storage.from('custom-cake-uploads').upload(path, file, {
    cacheControl: '3600',
    upsert: false,
    contentType: file.type,
  });
  if (uploadError) throw uploadError;

  const { data: signedData } = await client.storage.from('custom-cake-uploads').createSignedUrl(path, 60 * 60);
  return {
    storage_path: path,
    preview_url: signedData?.signedUrl || '',
  };
}
