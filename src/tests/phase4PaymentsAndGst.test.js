import { describe, expect, it, vi } from 'vitest';
import { calculateGstDisplayBreakdown, GST_RATE_OPTIONS } from '../utils/pricing';
import { buildEstimatedCheckoutPreview } from '../services/checkoutService';
import { buildPrintableInvoiceDocument, issueOrderInvoice } from '../services/invoiceService';
import {
  buildRazorpayCheckoutOptions,
  createRazorpayOrder,
  fetchAdminPaymentLedger,
  initiateAdminRefund,
  verifyRazorpayPayment,
} from '../services/paymentService';
import { requireSupabase } from '../services/supabaseClient';
import { buildAppUrl } from '../utils/appUrl';
import { ORDER_STATUS_META, ORDER_TRANSITIONS, PAYMENT_STATUS_META } from '../utils/orderTransitions';
import {
  hmacSha256Hex,
  resolveRazorpayCredentials,
  resolveRazorpayWebhookSecrets,
  verifyCheckoutSignature,
  verifyWebhookSignature,
} from '../../supabase/functions/_shared/razorpay.ts';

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

  it('falls back cleanly to live orders payment summary when payments table is not migrated yet', async () => {
    const createBuilder = (result) => {
      const builder = {
        select: () => builder,
        order: () => builder,
        limit: () => builder,
        eq: () => builder,
        gte: () => builder,
        lte: () => builder,
        then: (resolve) => resolve(result),
      };
      return builder;
    };

    requireSupabase.mockReturnValueOnce({
      from: (table) => {
        if (table === 'payments') {
          return createBuilder({
            data: null,
            error: { code: 'PGRST205', message: 'Could not find the table public.payments in the schema cache' },
          });
        }
        return createBuilder({
          data: [
            {
              id: 'ord-101',
              order_number: 'BB-20261208-0001',
              order_status: 'placed',
              payment_status: 'cod_pending',
              payment_method: 'cod',
              fulfilment_type: 'delivery',
              customer_name_snapshot: 'Aarav',
              customer_email_snapshot: 'aarav@example.com',
              customer_phone_snapshot: '9999999999',
              total_amount: 650,
              created_at: '2026-12-08T10:00:00Z',
            },
          ],
          error: null,
        });
      },
    });

    const ledger = await fetchAdminPaymentLedger();
    expect(ledger.missingPaymentsMigration).toBe(true);
    expect(ledger.rows).toHaveLength(1);
    expect(ledger.rows[0].isOrderFallback).toBe(true);
    expect(ledger.rows[0].provider).toBe('cod');
    expect(ledger.rows[0].status).toBe('cod_pending');
    expect(ledger.rows[0].order.order_number).toBe('BB-20261208-0001');
  });
});

describe('Phase 4 GST rate presets (0/5/12/18/28%), shipping tax & tax invoices', () => {
  it('supports all GST presets (0, 5, 12, 18, 28) with deterministic rounding', () => {
    expect(GST_RATE_OPTIONS).toEqual([0, 5, 12, 18, 28]);
    for (const rate of GST_RATE_OPTIONS) {
      const cfg = {
        id: `tax-${rate}`,
        is_active: true,
        tax_type: 'gst',
        pricing_mode: 'exclusive',
        tax_components: [
          { component_type: 'CGST', rate_percent: rate / 2, is_active: true },
          { component_type: 'SGST', rate_percent: rate / 2, is_active: true },
          { component_type: 'IGST', rate_percent: rate, is_active: true },
        ],
      };
      const res = calculateGstDisplayBreakdown(333, cfg, true, {
        sellerState: 'Karnataka',
        buyerState: 'Karnataka',
      });
      expect(res.totalTax).toBe(Math.round(((333 * (rate / 2)) / 100) * 100) / 100 * 2);
    }
  });

  it('calculates shipping tax cleanly when shipping_taxable is enabled', async () => {
    const shipCfg = {
      id: 'tax-ship-18',
      is_active: true,
      tax_type: 'gst',
      tax_components: [
        { component_type: 'CGST', rate_percent: 9, is_active: true },
        { component_type: 'SGST', rate_percent: 9, is_active: true },
        { component_type: 'IGST', rate_percent: 18, is_active: true },
      ],
    };

    const preview = await buildEstimatedCheckoutPreview({
      items: [{ product_id: 'p1', quantity: 1, unit_price: 500 }],
      fulfilmentType: 'delivery',
      deliveryState: 'Karnataka',
      businessSettings: {
        delivery_enabled: true,
        default_delivery_charge: 100,
        shipping_taxable: true,
        is_gst_registered: true,
        registered_state: 'Karnataka',
      },
      shippingTaxConfig: shipCfg,
    });

    expect(preview.delivery_charge).toBe(100);
    expect(preview.shipping_tax_amount).toBe(18);
    expect(preview.tax_amount).toBe(18);
    expect(preview.total_amount).toBe(618);
  });

  it('renders a Tax Invoice with GSTIN & tax breakdown only when GST registered', () => {
    const html = buildPrintableInvoiceDocument(
      {
        invoice_number: 'BB-INV-20261209-00002',
        invoice_type: 'tax_invoice',
        issued_at: '2026-12-09T10:00:00Z',
        seller_gstin_snapshot: '29ABCDE1234F1Z5',
        supply_type: 'intra_state',
        seller_snapshot: {
          legal_business_name: 'Bite & Bliss Patisserie',
          is_gst_registered: true,
          gstin: '29ABCDE1234F1Z5',
        },
        buyer_snapshot: { name: 'Riya', fulfilment_type: 'delivery' },
        subtotal_amount: 1000,
        discount_amount: 100,
        delivery_charge: 50,
        shipping_tax_amount: 9,
        tax_amount: 54,
        tax_breakdown_json: [
          { component_type: 'CGST', rate_percent: 2.5, tax_amount: 22.5 },
          { component_type: 'SGST', rate_percent: 2.5, tax_amount: 22.5 },
        ],
        total_amount: 1004,
        payment_method_snapshot: 'razorpay',
        payment_reference_snapshot: 'pay_Rzp123',
        payment_status_snapshot: 'paid',
        invoice_items: [],
      },
      { id: 'ord-2', order_number: 'BB-20261209-0002' }
    );

    expect(html).toContain('TAX INVOICE');
    expect(html).toContain('29ABCDE1234F1Z5');
    expect(html).toContain('CGST (2.5%)');
    expect(html).toContain('Shipping Tax');
  });
});

describe('Phase 4 payment signature verification, statuses & RBAC security', () => {
  it('verifies valid Razorpay checkout and webhook HMAC-SHA256 signatures and rejects tampered payloads', async () => {
    const keySecret = 'rzp_test_secret_12345';
    const orderId = 'order_RzpTest01';
    const paymentId = 'pay_RzpTest01';
    const validSig = await hmacSha256Hex(keySecret, `${orderId}|${paymentId}`);

    expect(
      await verifyCheckoutSignature({
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: validSig,
        keySecret,
      })
    ).toBe(true);

    expect(
      await verifyCheckoutSignature({
        razorpayOrderId: orderId,
        razorpayPaymentId: 'pay_Tampered99',
        razorpaySignature: validSig,
        keySecret,
      })
    ).toBe(false);

    const webhookSecret = 'whsec_test_999';
    const rawBody = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: paymentId } } } });
    const whSig = await hmacSha256Hex(webhookSecret, rawBody);

    expect(await verifyWebhookSignature({ rawBody, signature: whSig, webhookSecret })).toBe(true);
    expect(
      await verifyWebhookSignature({ rawBody: `${rawBody} `, signature: whSig, webhookSecret })
    ).toBe(false);
  });

  it('covers all required payment & order refund/retry state transitions', () => {
    for (const status of [
      'pending',
      'authorized',
      'paid',
      'failed',
      'cancelled',
      'refund_pending',
      'partially_refunded',
      'refunded',
      'cod_pending',
      'cod_collected',
    ]) {
      expect(PAYMENT_STATUS_META[status]).toBeDefined();
    }
    expect(ORDER_STATUS_META.payment_pending).toBeDefined();
    expect(ORDER_TRANSITIONS.payment_failed).toContain('payment_pending');
    expect(ORDER_TRANSITIONS.completed).toContain('refund_pending');
    expect(ORDER_TRANSITIONS.refund_pending).toContain('refunded');
  });

  it('surfaces backend verification, refund authorization, and duplicate invoice rejections cleanly', async () => {
    requireSupabase.mockReturnValueOnce({
      functions: {
        invoke: vi.fn().mockResolvedValue({ data: { error: 'Invalid payment signature' }, error: null }),
      },
    });
    await expect(
      verifyRazorpayPayment({
        orderId: 'ord-1',
        razorpayOrderId: 'order_1',
        razorpayPaymentId: 'pay_1',
        razorpaySignature: 'bad_sig',
      })
    ).rejects.toThrow('Invalid payment signature');

    requireSupabase.mockReturnValueOnce({
      functions: {
        invoke: vi.fn().mockResolvedValue({
          data: { error: 'Forbidden: orders.manage permission required' },
          error: null,
        }),
      },
    });
    await expect(
      initiateAdminRefund({ paymentId: 'pay-row-1', amount: 100, reason: 'Unauthorized attempt' })
    ).rejects.toThrow('orders.manage');

    requireSupabase.mockReturnValueOnce({
      functions: {
        invoke: vi.fn().mockResolvedValue({ data: null, error: { message: 'Not deployed' } }),
      },
      rpc: vi.fn().mockResolvedValue({
        data: { id: 'inv-1', invoice_number: 'BB-INV-20261209-00001' },
        error: null,
      }),
    });
    const inv = await issueOrderInvoice({ orderId: 'ord-1' });
    expect(inv.invoice_number).toBe('BB-INV-20261209-00001');
  });

  it('supports live (rzp_live_*) and test (rzp_test_*) Razorpay keys, rejects invalid keys, and filters legacy DEMO- records', async () => {
    requireSupabase.mockReturnValueOnce({
      functions: {
        invoke: vi.fn().mockResolvedValue({
          data: { key_id: 'invalid_key_123', razorpay_order_id: 'order_1', amount: 50000 },
          error: null,
        }),
      },
    });
    await expect(createRazorpayOrder({ items: [{ product_id: 'p1', quantity: 1 }] })).rejects.toThrow(
      /Invalid Razorpay Key ID/i
    );

    requireSupabase.mockReturnValueOnce({
      functions: {
        invoke: vi.fn().mockResolvedValue({
          data: {
            key_id: 'rzp_live_valid123',
            razorpay_order_id: 'order_live_1',
            order_id: 'ord-1',
            amount: 50000,
          },
          error: null,
        }),
      },
    });
    const liveOk = await createRazorpayOrder({ items: [{ product_id: 'p1', quantity: 1 }] });
    expect(liveOk.key_id).toBe('rzp_live_valid123');

    requireSupabase.mockReturnValueOnce({
      functions: {
        invoke: vi.fn().mockResolvedValue({
          data: {
            key_id: 'rzp_test_valid123',
            razorpay_order_id: 'order_test_1',
            order_id: 'ord-2',
            amount: 50000,
          },
          error: null,
        }),
      },
    });
    const testOk = await createRazorpayOrder({ items: [{ product_id: 'p1', quantity: 1 }] });
    expect(testOk.key_id).toBe('rzp_test_valid123');

    const chain = (result) => {
      const b = {
        select: () => b,
        order: () => b,
        eq: () => b,
        gte: () => b,
        lte: () => b,
        then: (resolve) => resolve(result),
      };
      return b;
    };
    requireSupabase.mockReturnValueOnce({
      from: () =>
        chain({
          data: [
            {
              id: 'pay-legacy-demo',
              provider: 'razorpay',
              razorpay_payment_id: 'DEMO-UPI-123',
              amount: 400,
              status: 'paid',
              order: { order_number: 'BB-DEMO-1' },
            },
            {
              id: 'pay-real-rzp',
              provider: 'razorpay',
              razorpay_order_id: 'order_test_99',
              razorpay_payment_id: 'pay_test_99',
              amount: 650,
              status: 'paid',
              order: { order_number: 'BB-20261209-9999' },
            },
          ],
          error: null,
        }),
    });

    const ledger = await fetchAdminPaymentLedger();
    expect(ledger.missingPaymentsMigration).toBe(false);
    expect(ledger.rows.map((r) => r.id)).toEqual(['pay-real-rzp']);
  });

  it('extracts detailed Edge Function HTTP errors instead of generic non-2xx messages', async () => {
    requireSupabase.mockReturnValueOnce({
      functions: {
        invoke: vi.fn().mockResolvedValue({
          data: null,
          error: {
            name: 'FunctionsHttpError',
            message: 'Edge Function returned a non-2xx status code',
            context: new Response(
              JSON.stringify({
                error: 'Could not find the function public.place_customer_order(p_payload) in the schema cache',
              }),
              { status: 400, headers: { 'Content-Type': 'application/json' } }
            ),
          },
        }),
      },
    });

    await expect(createRazorpayOrder({ items: [{ product_id: 'p1', quantity: 1 }] })).rejects.toThrow(
      /Database migrations are pending in Supabase/i
    );

    requireSupabase.mockReturnValueOnce({
      functions: {
        invoke: vi.fn().mockResolvedValue({
          data: null,
          error: {
            name: 'FunctionsHttpError',
            message: 'Edge Function returned a non-2xx status code',
            context: new Response(JSON.stringify({ error: 'Razorpay TEST MODE secrets are not configured' }), {
              status: 503,
              headers: { 'Content-Type': 'application/json' },
            }),
          },
        }),
      },
    });

    await expect(createRazorpayOrder({ items: [{ product_id: 'p1', quantity: 1 }] })).rejects.toThrow(
      'Razorpay TEST MODE secrets are not configured'
    );
  });

  it('resolves matching Razorpay Live and Test credentials from Deno env and rejects mismatched mode keys', () => {
    const mockEnv = (map) => {
      vi.stubGlobal('Deno', { env: { get: (k) => map[k] ?? '' } });
    };

    try {
      // 1. Default RAZORPAY_KEY_ID = rzp_live_* in live mode
      mockEnv({ RAZORPAY_KEY_ID: 'rzp_live_abc', RAZORPAY_KEY_SECRET: 'live_sec_1' });
      expect(resolveRazorpayCredentials({ configuredMode: 'live' })).toEqual({
        keyId: 'rzp_live_abc',
        keySecret: 'live_sec_1',
        mode: 'live',
      });

      // 2. Test mode selected while only rzp_live_* default key exists -> rejects mismatch
      expect(() => resolveRazorpayCredentials({ configuredMode: 'test' })).toThrow(/not a Test key/i);

      // 3. Dedicated RAZORPAY_TEST_* and RAZORPAY_LIVE_* keys configured side by side
      mockEnv({
        RAZORPAY_KEY_ID: 'rzp_live_abc',
        RAZORPAY_KEY_SECRET: 'live_sec_1',
        RAZORPAY_TEST_KEY_ID: 'rzp_test_xyz',
        RAZORPAY_TEST_KEY_SECRET: 'test_sec_1',
        RAZORPAY_LIVE_WEBHOOK_SECRET: 'whsec_live',
        RAZORPAY_TEST_WEBHOOK_SECRET: 'whsec_test',
      });
      expect(resolveRazorpayCredentials({ configuredMode: 'test' })).toEqual({
        keyId: 'rzp_test_xyz',
        keySecret: 'test_sec_1',
        mode: 'test',
      });
      expect(resolveRazorpayCredentials({ configuredMode: 'live' })).toEqual({
        keyId: 'rzp_live_abc',
        keySecret: 'live_sec_1',
        mode: 'live',
      });
      expect(resolveRazorpayWebhookSecrets()).toEqual(['whsec_live', 'whsec_test']);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('builds Razorpay checkout options with dark backdrop and explicit full payment blocks', () => {
    const opts = buildRazorpayCheckoutOptions({
      rzpInit: {
        key_id: 'rzp_live_123',
        amount: 87500,
        currency: 'INR',
        order_number: 'BB-123',
        razorpay_order_id: 'order_123',
        enabled_methods: { upi: true, card: true, netbanking: true, wallet: false },
      },
      handler: vi.fn(),
      ondismiss: vi.fn(),
    });

    expect(opts.theme.backdrop_color).toBe('rgba(8, 8, 7, 0.82)');
    expect(opts.config.display.preferences.show_default_blocks).toBe(false);
    expect(opts.config.display.blocks.payment_methods.instruments).toEqual([
      { method: 'upi' },
      { method: 'card' },
      { method: 'netbanking' },
    ]);
  });

  it('refreshes stale session automatically and retries once on 401 Edge Function error', async () => {
    const invokeMock = vi
      .fn()
      .mockResolvedValueOnce({
        data: null,
        error: {
          name: 'FunctionsHttpError',
          message: 'Edge Function returned a non-2xx status code',
          context: new Response(JSON.stringify({ error: 'Invalid or expired session' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          }),
        },
      })
      .mockResolvedValueOnce({
        data: {
          key_id: 'rzp_live_refreshed',
          razorpay_order_id: 'order_refreshed',
          order_id: 'ord-1',
          amount: 50000,
        },
        error: null,
      });

    requireSupabase.mockReturnValueOnce({
      auth: {
        getSession: vi.fn().mockResolvedValue({
          data: {
            session: {
              access_token: 'stale-jwt',
              expires_at: Math.floor(Date.now() / 1000) + 600,
            },
          },
        }),
        refreshSession: vi.fn().mockResolvedValue({
          data: {
            session: {
              access_token: 'fresh-jwt',
              expires_at: Math.floor(Date.now() / 1000) + 3600,
            },
          },
        }),
        signOut: vi.fn().mockResolvedValue({}),
      },
      functions: { invoke: invokeMock },
    });

    const res = await createRazorpayOrder({ items: [{ product_id: 'p1', quantity: 1 }] });
    expect(res.key_id).toBe('rzp_live_refreshed');
    expect(invokeMock).toHaveBeenCalledTimes(2);
    expect(invokeMock.mock.calls[0][1].headers.Authorization).toBe('Bearer stale-jwt');
    expect(invokeMock.mock.calls[1][1].headers.Authorization).toBe('Bearer fresh-jwt');
  });
});
