export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
];

export const ALLOWED_BRAND_MIME_TYPES = [
  ...ALLOWED_IMAGE_MIME_TYPES,
  'image/svg+xml',
];

export function validateImageFile(file, allowedTypes = ALLOWED_IMAGE_MIME_TYPES) {
  if (!file) return 'Please select a file.';
  if (!allowedTypes.includes(file.type)) {
    return `Unsupported file format (${file.type || 'unknown'}). Allowed: JPG, PNG, WebP${allowedTypes.includes('image/svg+xml') ? ', SVG' : ', AVIF'}.`;
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return `File exceeds maximum size of 5 MB (${(file.size / (1024 * 1024)).toFixed(2)} MB).`;
  }
  return null;
}

export function validateProductPricing({
  selling_price,
  mrp,
  discount_active,
  discount_type,
  discount_value,
  discount_start_at,
  discount_end_at,
}) {
  const errors = {};
  const price = Number(selling_price);

  if (selling_price === '' || selling_price === null || Number.isNaN(price) || price < 0) {
    errors.selling_price = 'Selling price must be 0 or greater.';
  }

  if (mrp !== '' && mrp !== null && mrp !== undefined) {
    const mrpNum = Number(mrp);
    if (Number.isNaN(mrpNum) || mrpNum < 0) {
      errors.mrp = 'MRP cannot be negative.';
    } else if (!Number.isNaN(price) && mrpNum < price) {
      errors.mrp = 'MRP cannot be lower than the selling price.';
    }
  }

  if (discount_active) {
    if (!discount_type) {
      errors.discount_type = 'Select a discount type when discount is active.';
    }
    const discNum = Number(discount_value);
    if (discount_value === '' || discount_value === null || Number.isNaN(discNum) || discNum <= 0) {
      errors.discount_value = 'Discount value must be greater than 0.';
    } else if (discount_type === 'percentage' && discNum > 100) {
      errors.discount_value = 'Percentage discount cannot exceed 100%.';
    } else if (discount_type === 'fixed_amount' && !Number.isNaN(price) && discNum > price) {
      errors.discount_value = 'Fixed discount cannot exceed selling price.';
    }
  }

  if (discount_start_at && discount_end_at && new Date(discount_end_at) < new Date(discount_start_at)) {
    errors.discount_end_at = 'Discount end date must be on or after start date.';
  }

  return errors;
}

export function validateCoupon({
  code,
  discount_type,
  discount_value,
  min_order_amount,
  valid_from,
  valid_until,
}) {
  const errors = {};
  if (!code || code.trim().length < 2) {
    errors.code = 'Coupon code must be at least 2 characters.';
  }
  const val = Number(discount_value);
  if (Number.isNaN(val) || val <= 0) {
    errors.discount_value = 'Discount value must be greater than 0.';
  } else if (discount_type === 'percentage' && val > 100) {
    errors.discount_value = 'Percentage discount cannot exceed 100%.';
  }
  if (min_order_amount !== '' && Number(min_order_amount) < 0) {
    errors.min_order_amount = 'Minimum order amount cannot be negative.';
  }
  if (!valid_from) errors.valid_from = 'Start date/time is required.';
  if (!valid_until) errors.valid_until = 'Expiry date/time is required.';
  if (valid_from && valid_until && new Date(valid_until) < new Date(valid_from)) {
    errors.valid_until = 'Expiry date must be after start date.';
  }
  return errors;
}
