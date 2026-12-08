import { describe, expect, it } from 'vitest';
import {
  calculateGstDisplayBreakdown,
  computeVariantAndProductPricing,
  getInventoryStockStatus,
  getProductAvailability,
  getProductRatingSummary,
} from '../utils/pricing';

describe('computeVariantAndProductPricing', () => {
  it('computes base pricing and MRP savings accurately', () => {
    const product = { selling_price: 999, mrp: 1200, discount_active: false };
    const res = computeVariantAndProductPricing(product);
    expect(res.effectiveUnitPrice).toBe(999);
    expect(res.displayMrp).toBe(1200);
    expect(res.discountAmount).toBe(201);
    expect(res.discountPercent).toBe(17);
    expect(res.hasDiscount).toBe(true);
  });

  it('applies variant price adjustment and override properly', () => {
    const product = { selling_price: 600, mrp: null, discount_active: false };
    const adjVariant = { price_adjustment: 350, selling_price_override: null };
    const ovrVariant = { price_adjustment: 350, selling_price_override: 1150 };

    expect(computeVariantAndProductPricing(product, adjVariant).effectiveUnitPrice).toBe(950);
    expect(computeVariantAndProductPricing(product, ovrVariant).effectiveUnitPrice).toBe(1150);
  });

  it('applies active percentage discount and adds customization surcharge without discounting surcharge', () => {
    const product = {
      selling_price: 1000,
      mrp: 1000,
      discount_active: true,
      discount_type: 'percentage',
      discount_value: 10,
      discount_start_at: '2020-01-01T00:00:00Z',
      discount_end_at: '2099-01-01T00:00:00Z',
    };
    const res = computeVariantAndProductPricing(product, null, 150);
    expect(res.effectiveUnitPrice).toBe(1050); // 900 + 150
    expect(res.displayMrp).toBe(1150); // 1000 + 150
    expect(res.discountAmount).toBe(100);
  });

  it('ignores expired discounts', () => {
    const product = {
      selling_price: 800,
      discount_active: true,
      discount_type: 'fixed_amount',
      discount_value: 100,
      discount_end_at: '2020-01-01T00:00:00Z',
    };
    expect(computeVariantAndProductPricing(product).effectiveUnitPrice).toBe(800);
  });
});

describe('getProductAvailability', () => {
  it('handles inactive, out-of-stock, low-stock, and backorder states', () => {
    expect(getProductAvailability({ is_active: false }).available).toBe(false);
    expect(
      getProductAvailability({
        is_active: true,
        inventory_items: [{ variant_id: null, track_inventory: true, available_quantity: 0, allow_backorder: false }],
      }).status
    ).toBe('out_of_stock');
    expect(
      getProductAvailability({
        is_active: true,
        inventory_items: [{ variant_id: null, track_inventory: true, available_quantity: 3, low_stock_threshold: 5, allow_backorder: false }],
      }).status
    ).toBe('low_stock');
    expect(
      getProductAvailability({
        is_active: true,
        inventory_items: [{ variant_id: null, track_inventory: true, available_quantity: 0, allow_backorder: true }],
      }).available
    ).toBe(true);
  });
});

describe('calculateGstDisplayBreakdown', () => {
  const taxCfg = {
    is_active: true,
    tax_type: 'gst',
    is_intra_state_default: true,
    tax_components: [
      { component_type: 'CGST', rate_percent: 2.5, is_active: true },
      { component_type: 'SGST', rate_percent: 2.5, is_active: true },
      { component_type: 'IGST', rate_percent: 5, is_active: true },
    ],
  };

  it('never fabricates GST breakdown when business is not GST registered', () => {
    const res = calculateGstDisplayBreakdown(1000, taxCfg, false);
    expect(res.applicable).toBe(false);
    expect(res.totalTax).toBe(0);
    expect(res.components).toEqual([]);
  });

  it('computes intra-state CGST + SGST accurately when GST registered', () => {
    const res = calculateGstDisplayBreakdown(1000, taxCfg, true);
    expect(res.applicable).toBe(true);
    expect(res.totalTax).toBe(50);
    expect(res.components).toHaveLength(2);
  });
});

describe('getProductRatingSummary', () => {
  it('computes approved review average and count', () => {
    const res = getProductRatingSummary({
      product_reviews: [
        { rating: 5, is_approved: true },
        { rating: 4, is_approved: true },
        { rating: 1, is_approved: false },
      ],
    });
    expect(res).toEqual({ count: 2, average: 4.5 });
  });
});

describe('getInventoryStockStatus', () => {
  it('classifies untracked, in stock, low stock, out of stock, and backorder accurately', () => {
    expect(getInventoryStockStatus(null).code).toBe('untracked');
    expect(getInventoryStockStatus({ track_inventory: false, stock_quantity: 0 }).code).toBe('untracked');
    expect(getInventoryStockStatus({ track_inventory: true, stock_quantity: 12, reserved_quantity: 2, low_stock_threshold: 5 })).toMatchObject({
      code: 'in_stock',
      tone: 'success',
      availableQty: 10,
    });
    expect(getInventoryStockStatus({ track_inventory: true, stock_quantity: 5, reserved_quantity: 2, low_stock_threshold: 5 })).toMatchObject({
      code: 'low_stock',
      tone: 'warning',
      availableQty: 3,
    });
    expect(getInventoryStockStatus({ track_inventory: true, stock_quantity: 2, reserved_quantity: 2, low_stock_threshold: 5, allow_backorder: false })).toMatchObject({
      code: 'out_of_stock',
      tone: 'danger',
      availableQty: 0,
    });
    expect(getInventoryStockStatus({ track_inventory: true, stock_quantity: 0, reserved_quantity: 0, allow_backorder: true })).toMatchObject({
      code: 'backorder',
      tone: 'warning',
      availableQty: 0,
    });
  });
});
