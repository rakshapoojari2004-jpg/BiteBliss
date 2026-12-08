import { describe, expect, it, vi } from 'vitest';
import { calculateGstDisplayBreakdown } from '../utils/pricing';
import { buildEstimatedCheckoutPreview } from '../services/checkoutService';
import { buildPrintableInvoiceDocument } from '../services/invoiceService';
import { buildAppUrl } from '../utils/appUrl';

vi.mock('../services/supabaseClient', () => ({
  isSupabaseConfigured: true,
  requireSupabase: vi.fn(() => ({})),
  supabase: {},
}));

describe('Phase 4 GST inclusive/exclusive & inter-state rules', () => {
  const gst5Config = {
    id: 'tax-5',
    is_active: true,
    tax_type: 'gst',
    is_intra_state_default: true,
    tax_components: [
      { component_type: 'CGST', rate_percent: 2.5, is_active: true },
      { component_type: 'SGST', rate_percent: 2.5, is_active: true },
      { component_type: 'IGST', rate_percent: 5, is_active: true },
    ],
  };

  it('switches cleanly between intra-state CGST+SGST and inter-state IGST', () => {
    const intra = calculateGstDisplayBreakdown(1000, gst5Config, true, {
      sellerState: 'Karnataka',
      buyerState: 'Karnataka',
    });
    expect(intra.supplyType).toBe('intra_state');
    expect(intra.totalTax).toBe(50);
    expect(intra.exclusiveAddition).toBe(50);
    expect(intra.components.map((c) => c.component_type)).toEqual(['CGST', 'SGST']);

    const inter = calculateGstDisplayBreakdown(1000, gst5Config, true, {
      sellerState: 'Karnataka',
      buyerState: 'Maharashtra',
    });
    expect(inter.supplyType).toBe('inter_state');
    expect(inter.totalTax).toBe(50);
    expect(inter.components.map((c) => c.component_type)).toEqual(['IGST']);
  });

  it('extracts inclusive GST without double-adding to payable total', async () => {
    const inclusiveCfg = { ...gst5Config, pricing_mode: 'inclusive' };
    const gst = calculateGstDisplayBreakdown(1050, inclusiveCfg, true, {
      sellerState: 'Karnataka',
      buyerState: 'Karnataka',
    });
    expect(gst.pricingMode).toBe('inclusive');
    expect(gst.taxableValue).toBe(1000);
    expect(gst.totalTax).toBe(50);
    expect(gst.exclusiveAddition).toBe(0);

    const preview = await buildEstimatedCheckoutPreview({
      items: [
        {
          product_id: 'p1',
          quantity: 1,
          unit_price: 1050,
          product: {
            id: 'p1',
            name: 'Luxury Box',
            selling_price: 1050,
            is_active: true,
            tax_configuration: inclusiveCfg,
          },
        },
      ],
      fulfilmentType: 'pickup',
      businessSettings: {
        pickup_enabled: true,
        is_gst_registered: true,
        registered_state: 'Karnataka',
      },
    });
    expect(preview.tax_amount).toBe(50);
    expect(preview.total_amount).toBe(1050);
  });

  it('enforces delivery_enabled & default_delivery_charge thresholds in estimated preview', async () => {
    const disabled = await buildEstimatedCheckoutPreview({
      items: [{ product_id: 'p1', quantity: 1, unit_price: 400 }],
      fulfilmentType: 'delivery',
      businessSettings: { delivery_enabled: false },
    });
    expect(disabled.valid).toBe(false);
    expect(disabled.errors[0]).toContain('disabled');

    const flatFee = await buildEstimatedCheckoutPreview({
      items: [{ product_id: 'p1', quantity: 1, unit_price: 400 }],
      fulfilmentType: 'delivery',
      businessSettings: {
        delivery_enabled: true,
        default_delivery_charge: 60,
        free_delivery_threshold: 500,
      },
    });
    expect(flatFee.delivery_charge).toBe(60);
    expect(flatFee.total_amount).toBe(460);

    const freeThreshold = await buildEstimatedCheckoutPreview({
      items: [{ product_id: 'p1', quantity: 2, unit_price: 400 }],
      fulfilmentType: 'delivery',
      businessSettings: {
        delivery_enabled: true,
        default_delivery_charge: 60,
        free_delivery_threshold: 500,
      },
    });
    expect(freeThreshold.delivery_charge).toBe(0);
    expect(freeThreshold.total_amount).toBe(800);
  });
});

describe('Phase 4 printable invoice snapshot & canonical domain links', () => {
  it('renders immutable invoice HTML without fabricating GSTIN for unregistered seller', () => {
    const html = buildPrintableInvoiceDocument(
      {
        invoice_number: 'BB-INV-20261208-00001',
        invoice_type: 'order_receipt',
        issued_at: '2026-12-08T10:00:00Z',
        seller_snapshot: { store_name: 'Bite & Bliss', is_gst_registered: false, gstin: null },
        buyer_snapshot: { name: 'Ananya', fulfilment_type: 'pickup' },
        subtotal_amount: 550,
        discount_amount: 0,
        delivery_charge: 0,
        shipping_tax_amount: 0,
        tax_amount: 0,
        total_amount: 550,
        payment_method_snapshot: 'cod',
        payment_status_snapshot: 'cod_pending',
        invoice_items: [
          {
            description_snapshot: 'Chocolate Cake (500g)',
            hsn_code_snapshot: '1905',
            quantity: 1,
            unit_price: 550,
            taxable_value: 550,
            tax_amount: 0,
            line_total: 550,
          },
        ],
      },
      { id: 'ord-1', order_number: 'BB-20261208-12345' }
    );

    expect(html).toContain('ORDER RECEIPT');
    expect(html).toContain('BB-INV-20261208-00001');
    expect(html).toContain('HSN: 1905');
    expect(html).not.toContain('GSTIN:');
  });

  it('builds canonical app links cleanly', () => {
    const url = buildAppUrl('/login');
    expect(url.endsWith('/login')).toBe(true);
    expect(url).not.toContain('//login');
  });
});
