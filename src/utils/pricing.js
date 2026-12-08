import { getTodayLocalDateString } from './formatters';

export function isDiscountActiveNow(product, now = new Date()) {
  if (!product?.discount_active || !product?.discount_value || Number(product.discount_value) <= 0) {
    return false;
  }
  if (product.discount_start_at && new Date(product.discount_start_at) > now) {
    return false;
  }
  if (product.discount_end_at && new Date(product.discount_end_at) < now) {
    return false;
  }
  return true;
}

export function roundMoney(val) {
  return Math.round((Number(val || 0) + Number.EPSILON) * 100) / 100;
}

export function computeVariantAndProductPricing(product, variant = null, customizationExtra = 0) {
  if (!product) {
    return {
      baseUnitPrice: 0,
      effectiveUnitPrice: 0,
      displayMrp: null,
      discountAmount: 0,
      discountPercent: 0,
      hasDiscount: false,
    };
  }

  const baseSelling = Number(product.selling_price || 0);
  const variantPrice = variant
    ? variant.selling_price_override !== null && variant.selling_price_override !== undefined
      ? Number(variant.selling_price_override)
      : baseSelling + Number(variant.price_adjustment || 0)
    : baseSelling;

  const baseUnitPrice = roundMoney(Math.max(variantPrice, 0));
  let discountedUnit = baseUnitPrice;

  if (isDiscountActiveNow(product)) {
    const discVal = Number(product.discount_value || 0);
    if (product.discount_type === 'percentage') {
      discountedUnit = roundMoney(Math.max(baseUnitPrice - (baseUnitPrice * discVal) / 100, 0));
    } else if (product.discount_type === 'fixed_amount') {
      discountedUnit = roundMoney(Math.max(baseUnitPrice - discVal, 0));
    }
  }

  const extra = roundMoney(Math.max(Number(customizationExtra || 0), 0));
  const effectiveUnitPrice = roundMoney(discountedUnit + extra);

  const productMrp = product.mrp !== null && product.mrp !== undefined ? Number(product.mrp) : null;
  let displayMrp = null;
  if (productMrp !== null && productMrp > discountedUnit) {
    displayMrp = roundMoney(Math.max(productMrp, baseUnitPrice) + extra);
  } else if (baseUnitPrice > discountedUnit) {
    displayMrp = roundMoney(baseUnitPrice + extra);
  }

  const discountAmount = displayMrp ? roundMoney(Math.max(displayMrp - effectiveUnitPrice, 0)) : 0;
  const discountPercent =
    displayMrp && displayMrp > 0 && discountAmount > 0
      ? Math.round((discountAmount / displayMrp) * 100)
      : 0;

  return {
    baseUnitPrice: roundMoney(baseUnitPrice + extra),
    effectiveUnitPrice,
    displayMrp,
    discountAmount,
    discountPercent,
    hasDiscount: discountAmount > 0,
  };
}

export function getProductAvailability(product, variant = null) {
  if (!product || product.is_active === false) {
    return { available: false, status: 'unavailable', label: 'Unavailable', maxQuantity: 0 };
  }
  if (variant && (variant.is_active === false || variant.is_available === false)) {
    return { available: false, status: 'unavailable', label: 'Variant Unavailable', maxQuantity: 0 };
  }

  const inventoryList = product.inventory_items || [];
  let inv = null;
  if (variant) {
    inv = inventoryList.find((i) => i.variant_id === variant.id) || inventoryList.find((i) => !i.variant_id) || null;
  } else {
    inv = inventoryList.find((i) => !i.variant_id) || inventoryList[0] || null;
  }

  if (!inv || inv.track_inventory === false) {
    return { available: true, status: 'in_stock', label: 'Available', maxQuantity: 50 };
  }

  const availableQty = Number(inv.available_quantity ?? Math.max((inv.stock_quantity || 0) - (inv.reserved_quantity || 0), 0));
  if (availableQty <= 0) {
    if (inv.allow_backorder) {
      return { available: true, status: 'backorder', label: 'Made to Order', maxQuantity: 20 };
    }
    return { available: false, status: 'out_of_stock', label: 'Out of Stock', maxQuantity: 0 };
  }

  if (availableQty <= Number(inv.low_stock_threshold ?? 5)) {
    return {
      available: true,
      status: 'low_stock',
      label: `Only ${availableQty} left`,
      maxQuantity: availableQty,
    };
  }

  return { available: true, status: 'in_stock', label: 'In Stock', maxQuantity: availableQty };
}

export function getInventoryStockStatus(inv) {
  if (!inv) {
    return { tone: 'neutral', code: 'untracked', label: 'Untracked (Available)', availableQty: null };
  }
  const stockQty = Number(inv.stock_quantity || 0);
  const reservedQty = Number(inv.reserved_quantity || 0);
  const availableQty = Number(inv.available_quantity ?? Math.max(stockQty - reservedQty, 0));
  const threshold = Number(inv.low_stock_threshold ?? 5);

  if (inv.track_inventory === false) {
    return { tone: 'neutral', code: 'untracked', label: 'Untracked', availableQty };
  }
  if (availableQty <= 0) {
    if (inv.allow_backorder) {
      return { tone: 'warning', code: 'backorder', label: 'Made to Order (0 Stock)', availableQty: 0 };
    }
    return { tone: 'danger', code: 'out_of_stock', label: 'Out of Stock', availableQty: 0 };
  }
  if (availableQty <= threshold) {
    return { tone: 'warning', code: 'low_stock', label: `Low Stock (${availableQty} left)`, availableQty };
  }
  return { tone: 'success', code: 'in_stock', label: 'In Stock', availableQty };
}

export function getPrimaryImage(product) {
  const imgs = [...(product?.product_images || [])].sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));
  return imgs.find((i) => i.is_primary) || imgs[0] || null;
}

export function getProductRatingSummary(product) {
  const reviews = (product?.product_reviews || []).filter((r) => r.is_approved !== false);
  if (reviews.length === 0) {
    return { count: 0, average: 0 };
  }
  const sum = reviews.reduce((acc, r) => acc + Number(r.rating || 0), 0);
  return {
    count: reviews.length,
    average: Math.round((sum / reviews.length) * 10) / 10,
  };
}

export const GST_RATE_OPTIONS = [0, 5, 12, 18, 28];

export function calculateGstDisplayBreakdown(
  taxableAmount,
  taxConfig,
  isGstRegistered,
  { sellerState = null, buyerState = null, pricingMode = null } = {}
) {
  if (!isGstRegistered || !taxConfig || !taxConfig.is_active || taxConfig.tax_type === 'none') {
    return {
      applicable: false,
      pricingMode: 'exclusive',
      supplyType: 'none',
      taxableValue: roundMoney(taxableAmount),
      totalTax: 0,
      exclusiveAddition: 0,
      components: [],
    };
  }

  const today = getTodayLocalDateString();
  if (taxConfig.effective_from && today < taxConfig.effective_from) {
    return {
      applicable: false,
      pricingMode: 'exclusive',
      supplyType: 'none',
      taxableValue: roundMoney(taxableAmount),
      totalTax: 0,
      exclusiveAddition: 0,
      components: [],
    };
  }
  if (taxConfig.effective_to && today > taxConfig.effective_to) {
    return {
      applicable: false,
      pricingMode: 'exclusive',
      supplyType: 'none',
      taxableValue: roundMoney(taxableAmount),
      totalTax: 0,
      exclusiveAddition: 0,
      components: [],
    };
  }

  const cleanSellerState = String(sellerState || '').trim().toLowerCase();
  const cleanBuyerState = String(buyerState || '').trim().toLowerCase();
  const isIntra =
    cleanSellerState && cleanBuyerState
      ? cleanSellerState === cleanBuyerState
      : Boolean(taxConfig.is_intra_state_default);
  const supplyType = isIntra ? 'intra_state' : 'inter_state';

  const resolvedMode = pricingMode || taxConfig.pricing_mode || 'exclusive';
  const activeComps = (taxConfig.tax_components || []).filter((c) => {
    if (!c.is_active || c.component_type === 'NONE') return false;
    return isIntra ? c.component_type === 'CGST' || c.component_type === 'SGST' : c.component_type === 'IGST';
  });

  const amountNum = roundMoney(taxableAmount);
  const totalRate = activeComps.reduce((sum, c) => sum + Number(c.rate_percent || 0), 0);
  const taxableValue =
    resolvedMode === 'inclusive' && totalRate > 0
      ? roundMoney((amountNum * 100) / (100 + totalRate))
      : amountNum;

  const components = activeComps.map((c) => {
    const rate = Number(c.rate_percent || 0);
    const amount = roundMoney((taxableValue * rate) / 100);
    return {
      component_type: c.component_type,
      rate_percent: rate,
      taxable_amount: taxableValue,
      tax_amount: amount,
      pricing_mode: resolvedMode,
    };
  });

  const totalTax = roundMoney(components.reduce((sum, c) => sum + c.tax_amount, 0));
  return {
    applicable: totalTax > 0 || components.length > 0,
    pricingMode: resolvedMode,
    supplyType,
    taxableValue,
    totalTax,
    exclusiveAddition: resolvedMode === 'inclusive' ? 0 : totalTax,
    components,
  };
}
