import { describe, expect, it } from 'vitest';
import { validateCoupon, validateImageFile, validateProductPricing } from '../utils/validators';

describe('validateProductPricing', () => {
  it('accepts valid selling price and MRP >= selling price', () => {
    const errs = validateProductPricing({
      selling_price: '850.00',
      mrp: '999.00',
      discount_active: false,
    });
    expect(errs).toEqual({});
  });

  it('rejects negative selling price and MRP lower than selling price', () => {
    const errs = validateProductPricing({
      selling_price: '900',
      mrp: '750',
      discount_active: true,
      discount_type: 'percentage',
      discount_value: '120',
    });
    expect(errs.mrp).toBeDefined();
    expect(errs.discount_value).toBeDefined();
  });

  it('rejects discount end date earlier than start date', () => {
    const errs = validateProductPricing({
      selling_price: '500',
      discount_active: true,
      discount_type: 'fixed_amount',
      discount_value: '50',
      discount_start_at: '2026-12-10T10:00',
      discount_end_at: '2026-12-05T10:00',
    });
    expect(errs.discount_end_at).toBeDefined();
  });
});

describe('validateCoupon', () => {
  it('validates coupon fields and expiry order', () => {
    const errs = validateCoupon({
      code: 'A',
      discount_type: 'percentage',
      discount_value: '150',
      min_order_amount: '-10',
      valid_from: '2026-12-10T00:00',
      valid_until: '2026-12-01T00:00',
    });
    expect(errs.code).toBeDefined();
    expect(errs.discount_value).toBeDefined();
    expect(errs.min_order_amount).toBeDefined();
    expect(errs.valid_until).toBeDefined();
  });
});

describe('validateImageFile', () => {
  it('rejects unsupported MIME types and oversized files', () => {
    const badMime = { name: 'doc.pdf', type: 'application/pdf', size: 1024 };
    expect(validateImageFile(badMime)).toMatch(/Unsupported file format/);

    const tooBig = { name: 'cake.png', type: 'image/png', size: 6 * 1024 * 1024 };
    expect(validateImageFile(tooBig)).toMatch(/exceeds maximum size/);

    const valid = { name: 'cake.webp', type: 'image/webp', size: 500 * 1024 };
    expect(validateImageFile(valid)).toBeNull();
  });
});
