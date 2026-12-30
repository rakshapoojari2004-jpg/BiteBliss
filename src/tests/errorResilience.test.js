import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  getErrorMessage,
  getTodayLocalDateString,
  isMissingDatabaseObjectError,
  toDateTimeLocalValue,
} from '../utils/formatters';
import {
  buildEstimatedCheckoutPreview,
  findDemoOrderRecord,
  placeCustomerOrder,
  previewCheckoutTotals,
  upsertDemoCustomerFromOrder,
} from '../services/checkoutService';
import {
  fetchProductReviews,
  fetchPublicBanners,
  fetchPublicBusinessSettings,
  fetchPublicCategories,
  fetchPublicOffers,
  fetchPublicProductBySlug,
  fetchPublicProducts,
  submitProductReview,
  subscribeNewsletter,
} from '../services/storefrontService';
import {
  cancelMyOrder,
  deleteMyAddress,
  fetchMyAddresses,
  fetchMyOrderDetail,
  fetchMyOrders,
  saveMyAddress,
} from '../services/customerService';
import {
  fetchCustomerDetail,
  fetchCustomers,
  fetchOrderDetail,
  fetchOrders,
  updateOrderStatus,
} from '../services/commerceService';
import { createStaffTask, fetchStaffTasks, updateStaffTaskStatus } from '../services/staffService';
import * as supabaseClientModule from '../services/supabaseClient';

vi.mock('../services/supabaseClient', () => ({
  isSupabaseConfigured: true,
  requireSupabase: vi.fn(),
  supabase: {},
}));

describe('formatters error & date helpers', () => {
  it('detects missing PostgREST & Postgres schema cache errors', () => {
    expect(isMissingDatabaseObjectError({ code: 'PGRST202', message: 'Could not find the function' })).toBe(true);
    expect(isMissingDatabaseObjectError({ code: 'PGRST205', message: 'Could not find the table' })).toBe(true);
    expect(isMissingDatabaseObjectError({ code: '42P01', message: 'relation does not exist' })).toBe(true);
    expect(isMissingDatabaseObjectError({ code: '23505', message: 'duplicate key' })).toBe(false);
  });

  it('translates cryptic database errors to actionable user messages', () => {
    const missingMsg = getErrorMessage({ code: 'PGRST202', message: 'Could not find the function public.foo' });
    expect(missingMsg).toContain('SQL migration');
    expect(missingMsg).not.toContain('PGRST202');

    const rlsMsg = getErrorMessage({ code: '42501', message: 'new row violates row-level security policy' });
    expect(rlsMsg).toContain('permission');
  });

  it('formats local date YYYY-MM-DD and datetime-local without UTC shifting', () => {
    const localDate = new Date(2026, 11, 4, 23, 30, 0);
    expect(getTodayLocalDateString(localDate)).toBe('2026-12-04');
    expect(toDateTimeLocalValue(localDate.toISOString())).toBe('2026-12-04T23:30');
    expect(toDateTimeLocalValue('')).toBe('');
  });
});

describe('checkout fallback & error handling', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('computes accurate estimated checkout preview with delivery & GST', async () => {
    const res = await buildEstimatedCheckoutPreview({
      items: [
        {
          product_id: 'p1',
          quantity: 2,
          customizations: [],
          product: {
            id: 'p1',
            name: 'Truffle Gateau',
            selling_price: 800,
            is_active: true,
            discount_active: false,
            tax_configuration: {
              is_active: true,
              tax_type: 'gst',
              is_intra_state_default: true,
              tax_components: [
                { component_type: 'CGST', rate_percent: 2.5, is_active: true },
                { component_type: 'SGST', rate_percent: 2.5, is_active: true },
              ],
            },
          },
        },
      ],
      fulfilmentType: 'delivery',
      postalCode: '400001',
      deliveryZones: [
        {
          id: 'z1',
          zone_name: 'South Mumbai',
          city: 'Mumbai',
          postal_codes: ['400001'],
          delivery_charge: 100,
          free_delivery_above: 2000,
          min_order_amount: 500,
        },
      ],
      businessSettings: { is_gst_registered: true, pickup_enabled: true },
    });

    expect(res.valid).toBe(true);
    expect(res.isMigrationPending).toBe(true);
    expect(res.subtotal_amount).toBe(1600);
    expect(res.delivery_charge).toBe(100);
    expect(res.tax_amount).toBe(80);
    expect(res.total_amount).toBe(1780);
  });

  it('falls back smoothly when preview_checkout_totals RPC returns PGRST202', async () => {
    supabaseClientModule.requireSupabase.mockReturnValue({
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { code: 'PGRST202', message: 'Could not find the function public.preview_checkout_totals' },
      }),
    });

    const preview = await previewCheckoutTotals({
      items: [
        {
          product_id: 'p1',
          quantity: 1,
          unit_price: 950,
          name: 'Gold Macaron Box',
        },
      ],
      fulfilmentType: 'pickup',
      businessSettings: { pickup_enabled: true, is_gst_registered: false },
    });

    expect(preview.isMigrationPending).toBe(true);
    expect(preview.subtotal_amount).toBe(950);
    expect(preview.total_amount).toBe(950);
  });

  it('throws friendly migration error from placeCustomerOrder when RPC is missing', async () => {
    supabaseClientModule.requireSupabase.mockReturnValue({
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { code: 'PGRST202', message: 'Could not find the function public.place_customer_order' },
      }),
    });

    await expect(placeCustomerOrder({ items: [] })).rejects.toMatchObject({
      isMissingMigration: true,
    });
  });

  it('blocks client demo_payment_reference & unverified razorpay placement while supporting COD local lookup', async () => {
    supabaseClientModule.requireSupabase.mockReturnValue({
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { code: 'PGRST202', message: 'Could not find the function public.place_customer_order' },
      }),
    });

    await expect(
      placeCustomerOrder({
        customer_name: 'Ananya Sharma',
        customer_phone: '+91 98765 43210',
        payment_method: 'razorpay',
        demo_payment_reference: 'DEMO-UPI-123456-ABCDEF',
        items: [{ product_id: 'p1', quantity: 1 }],
      })
    ).rejects.toThrow(/Demo payment submissions are disabled/i);

    await expect(
      placeCustomerOrder({
        customer_name: 'Ananya Sharma',
        customer_phone: '+91 98765 43210',
        payment_method: 'razorpay',
        items: [{ product_id: 'p1', quantity: 1 }],
      })
    ).rejects.toThrow(/server Edge Function/i);

    const res = await placeCustomerOrder(
      {
        customer_name: 'Ananya Sharma',
        customer_phone: '+91 98765 43210',
        payment_method: 'cod',
        items: [{ product_id: 'p1', quantity: 1 }],
      },
      {
        preview: {
          subtotal_amount: 550,
          discount_amount: 0,
          delivery_charge: 50,
          tax_amount: 0,
          total_amount: 600,
          items: [{ product_id: 'p1', name: 'Truffle Pastry', quantity: 1, unit_price: 550, line_subtotal: 550 }],
        },
        allowDemoFallback: true,
      }
    );

    expect(res.payment_status).toBe('cod_pending');
    expect(res.payment_reference).toBeNull();
    expect(res.order_number).toMatch(/^BB-LOCAL-/);

    const found = findDemoOrderRecord(res.order_number, res.guest_lookup_token);
    expect(found).not.toBeNull();
    expect(found.total_amount).toBe(600);
  });
});

describe('reviews & offers resilience', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns empty array when product_reviews table is missing in schema cache', async () => {
    const chain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      then: (resolve) =>
        resolve({
          data: null,
          error: { code: 'PGRST205', message: "Could not find the table 'public.product_reviews' in the schema cache" },
        }),
    };
    supabaseClientModule.requireSupabase.mockReturnValue({ from: () => chain });

    await expect(fetchProductReviews('prod-1')).resolves.toEqual([]);
  });

  it('saves review locally when submit_product_review RPC is missing and merges it into fetchProductReviews', async () => {
    const chain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      then: (resolve) =>
        resolve({
          data: null,
          error: { code: 'PGRST205', message: "Could not find the table 'public.product_reviews' in the schema cache" },
        }),
    };
    supabaseClientModule.requireSupabase.mockReturnValue({
      from: () => chain,
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { code: 'PGRST202', message: 'Could not find the function public.submit_product_review' },
      }),
    });

    const submitted = await submitProductReview({
      productId: 'p1',
      rating: 5,
      title: 'Delicious',
      comment: 'Rich ganache and balanced sweetness!',
      reviewerName: 'Raksha',
      productName: 'Butterscotch Crunch Cake',
      productSlug: 'butterscotch-crunch-cake',
    });
    expect(submitted.isDemoReview).toBe(true);
    expect(submitted.rating).toBe(5);

    const fetched = await fetchProductReviews('p1');
    expect(fetched).toHaveLength(1);
    expect(fetched[0].comment).toBe('Rich ganache and balanced sweetness!');
  });

  it('records newsletter subscription locally when newsletter_subscribers table is missing', async () => {
    supabaseClientModule.requireSupabase.mockReturnValue({
      from: () => ({
        insert: vi.fn().mockResolvedValue({
          error: { code: 'PGRST205', message: "Could not find the table 'public.newsletter_subscribers' in the schema cache" },
        }),
      }),
    });

    const first = await subscribeNewsletter('patisserie@example.com');
    expect(first).toEqual({ alreadySubscribed: false, isLocalFallback: true });

    const second = await subscribeNewsletter('patisserie@example.com');
    expect(second).toEqual({ alreadySubscribed: true, isLocalFallback: true });
  });

  it('isolates coupons permission failure in fetchPublicOffers', async () => {
    const makeChain = (res) => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      lte: vi.fn().mockReturnThis(),
      gte: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      then: (resolve) => resolve(res),
    });

    supabaseClientModule.requireSupabase.mockReturnValue({
      from: (tbl) =>
        tbl === 'coupons'
          ? makeChain({ data: null, error: { code: '42501', message: 'permission denied for table coupons' } })
          : makeChain({ data: [{ id: 'b1', title: 'Festive Promo', is_active: true }], error: null }),
    });

    const offers = await fetchPublicOffers();
    expect(offers.coupons).toEqual([]);
    expect(offers.banners).toHaveLength(1);
  });
});

describe('customer order history & address fallback', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('retrieves, views, and cancels demo order history when customerId is null', async () => {
    supabaseClientModule.requireSupabase.mockReturnValue({
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { code: 'PGRST202', message: 'Could not find the function public.place_customer_order' },
      }),
      from: () => ({
        select: vi.fn().mockReturnThis(),
        ilike: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        then: (resolve) => resolve({ data: null, error: { code: '42501', message: 'permission denied' } }),
      }),
    });

    const placed = await placeCustomerOrder(
      {
        customer_name: 'Riya Patel',
        customer_email: 'riya@example.com',
        customer_phone: '+91 98765 00000',
        payment_method: 'cod',
        items: [{ product_id: 'p1', quantity: 1 }],
      },
      {
        userId: 'user-riya',
        preview: {
          subtotal_amount: 450,
          discount_amount: 0,
          delivery_charge: 0,
          tax_amount: 0,
          total_amount: 450,
          items: [{ product_id: 'p1', name: 'Classic Tiramisu', quantity: 1, unit_price: 450, line_subtotal: 450 }],
        },
        allowDemoFallback: true,
      }
    );

    const list = await fetchMyOrders({ customerId: null, userEmail: 'riya@example.com', userId: 'user-riya' });
    expect(list.some((o) => o.order_number === placed.order_number)).toBe(true);

    const detail = await fetchMyOrderDetail(placed.id, { customerId: null, userId: 'user-riya' });
    expect(detail?.order_number).toBe(placed.order_number);

    const cancelled = await cancelMyOrder(placed.id, 'Changed plans');
    expect(cancelled.order_status).toBe('cancelled');
  });

  it('manages saved addresses locally when Phase 2 customerId is null', async () => {
    const saved = await saveMyAddress(
      null,
      {
        label: 'Home',
        recipient_name: 'Riya Patel',
        phone: '9876500000',
        address_line_1: '12 Rose Villa',
        city: 'Mumbai',
        state: 'Maharashtra',
        postal_code: '400001',
        is_default: true,
      },
      null,
      'user-riya'
    );

    let addrs = await fetchMyAddresses(null, 'user-riya');
    expect(addrs).toHaveLength(1);
    expect(addrs[0].postal_code).toBe('400001');

    await deleteMyAddress(null, saved.id, 'user-riya');
    addrs = await fetchMyAddresses(null, 'user-riya');
    expect(addrs).toHaveLength(0);
  });

  it('adds customer and order info to Admin Customers & Admin Orders when an order is placed', async () => {
    const emptyQuery = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      ilike: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      or: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      then: (resolve) => resolve({ data: [], error: null }),
    };
    supabaseClientModule.requireSupabase.mockReturnValue({
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { code: 'PGRST202', message: 'Could not find the function public.place_customer_order' },
      }),
      from: () => ({
        ...emptyQuery,
        insert: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnThis(),
          single: vi.fn().mockResolvedValue({ data: null, error: { code: '42501', message: 'permission denied' } }),
          maybeSingle: vi.fn().mockResolvedValue({ data: null, error: { code: '42501', message: 'permission denied' } }),
        }),
      }),
    });

    const order = await placeCustomerOrder(
      {
        customer_name: 'Raksha Poojary',
        customer_email: 'poojaryraksha58@gmail.com',
        customer_phone: '+91 98765 11111',
        fulfilment_type: 'delivery',
        delivery_address: {
          address_line_1: '21 Gold Avenue',
          city: 'Mumbai',
          state: 'Maharashtra',
          postal_code: '400001',
        },
        payment_method: 'cod',
        items: [{ product_id: 'p1', quantity: 2 }],
      },
      {
        userId: 'user-raksha',
        preview: {
          subtotal_amount: 1100,
          discount_amount: 0,
          delivery_charge: 0,
          tax_amount: 0,
          total_amount: 1100,
          items: [{ product_id: 'p1', name: 'Butterscotch Crunch Cake', quantity: 2, unit_price: 550, line_subtotal: 1100 }],
        },
        allowDemoFallback: true,
      }
    );

    const adminOrders = await fetchOrders({});
    expect(adminOrders.some((o) => o.order_number === order.order_number)).toBe(true);

    const adminOrderDetail = await fetchOrderDetail(order.id);
    expect(adminOrderDetail.customer_name_snapshot).toBe('Raksha Poojary');

    const updatedOrder = await updateOrderStatus({ orderId: order.id, newStatus: 'confirmed', note: 'Verified by Admin' });
    expect(updatedOrder.order_status).toBe('confirmed');

    const adminCustomers = await fetchCustomers('');
    const cust = adminCustomers.find((c) => c.email === 'poojaryraksha58@gmail.com');
    expect(cust).toBeDefined();
    expect(cust.full_name).toBe('Raksha Poojary');
    expect(cust.orders.some((o) => o.order_number === order.order_number)).toBe(true);

    const custDetail = await fetchCustomerDetail(cust.id);
    expect(custDetail.customer_addresses).toHaveLength(1);
    expect(custDetail.orders.some((o) => o.order_number === order.order_number)).toBe(true);
  });

  it('registers non-staff customer logins in Customers list without granting staff role', async () => {
    supabaseClientModule.requireSupabase.mockReturnValue({
      from: () => ({
        select: vi.fn().mockReturnThis(),
        or: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        then: (resolve) => resolve({ data: [], error: null }),
      }),
    });

    upsertDemoCustomerFromOrder({
      fullName: 'Neha Verma',
      email: 'neha.customer@example.com',
      phone: '+91 98000 12345',
      userId: 'user-neha',
    });

    const customers = await fetchCustomers('');
    expect(customers.some((c) => c.email === 'neha.customer@example.com' && c.full_name === 'Neha Verma')).toBe(true);
  });

  it('creates, lists, and transitions staff tasks cleanly even when staff_tasks table is absent', async () => {
    const missingErr = { code: 'PGRST205', message: "Could not find the table 'public.staff_tasks' in the schema cache" };
    supabaseClientModule.requireSupabase.mockReturnValue({
      rpc: vi.fn().mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } }),
      from: () => ({
        select: vi.fn().mockReturnThis(),
        insert: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: null, error: missingErr }),
        then: (resolve) => resolve({ data: null, error: missingErr }),
      }),
    });

    const created = await createStaffTask({
      title: 'Prepare Chocolate Truffle',
      task_type: 'preparation',
      priority: 'high',
      assigned_to: 'staff-1',
    });
    expect(created.id).toMatch(/^demo-task-/);
    expect(created.status).toBe('pending');

    const tasks = await fetchStaffTasks({});
    expect(tasks.some((t) => t.id === created.id)).toBe(true);

    const updated = await updateStaffTaskStatus({ taskId: created.id, status: 'completed', note: 'Baked and glazed' });
    expect(updated.status).toBe('completed');
  });

  it('serves cached homepage images, categories, banners, and products when anonymous RLS returns empty', async () => {
    const makeChain = (res) => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue(res),
      then: (resolve) => resolve(res),
    });

    // 1. Authenticated visit populates storefront cache with real image URLs
    supabaseClientModule.requireSupabase.mockReturnValue({
      from: (tbl) => {
        if (tbl === 'business_settings') {
          return makeChain({ data: { store_name: 'Bite & Bliss', logo_url: 'https://cdn.example/logo.png' }, error: null });
        }
        if (tbl === 'categories') {
          return makeChain({
            data: [{ id: 'cat-1', name: 'Cakes', slug: 'cakes', image_url: 'https://cdn.example/cakes.jpg', is_active: true }],
            error: null,
          });
        }
        if (tbl === 'banners') {
          return makeChain({
            data: [{ id: 'ban-1', title: 'Festive Collection', image_url: 'https://cdn.example/banner.jpg', is_active: true }],
            error: null,
          });
        }
        if (tbl === 'products') {
          return makeChain({
            data: [
              {
                id: 'prod-1',
                name: 'Truffle Royale',
                slug: 'truffle-royale',
                is_active: true,
                is_featured: true,
                selling_price: 950,
                product_images: [{ id: 'img-1', image_url: 'https://cdn.example/truffle.jpg', is_primary: true }],
              },
            ],
            error: null,
          });
        }
        return makeChain({ data: [], error: null });
      },
    });

    await fetchPublicBusinessSettings();
    await fetchPublicCategories();
    await fetchPublicBanners();
    await fetchPublicProducts();

    // 2. Subsequent logged-out (anon) visit returns [] / null from RLS -> cache keeps exact images visible
    supabaseClientModule.requireSupabase.mockReturnValue({
      from: (tbl) =>
        tbl === 'business_settings'
          ? makeChain({ data: null, error: null })
          : makeChain({ data: [], error: null }),
    });

    const anonSettings = await fetchPublicBusinessSettings();
    const anonCats = await fetchPublicCategories();
    const anonBanners = await fetchPublicBanners();
    const anonProducts = await fetchPublicProducts();

    expect(anonSettings?.logo_url).toBe('https://cdn.example/logo.png');
    expect(anonCats[0]?.image_url).toBe('https://cdn.example/cakes.jpg');
    expect(anonBanners[0]?.image_url).toBe('https://cdn.example/banner.jpg');
    expect(anonProducts[0]?.product_images[0]?.image_url).toBe('https://cdn.example/truffle.jpg');
  });

  it('fetchPublicProductBySlug includes product_customization_options once without duplicate PostgREST embeds', async () => {
    let capturedSelect = '';
    const chain = {
      select: vi.fn((sel) => {
        capturedSelect = sel;
        return chain;
      }),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({
        data: {
          id: 'prod-tiramisu',
          name: 'Classic Tiramisu',
          slug: 'classic-tiramisu',
          product_images: [],
          product_variants: [],
          product_customization_options: [
            { id: 'opt-1', option_key: 'choose_tiramisu_size', option_label: 'Choose Tiramisu Size', is_active: true, display_order: 0 },
          ],
        },
        error: null,
      }),
    };
    supabaseClientModule.requireSupabase.mockReturnValue({ from: () => chain });

    const product = await fetchPublicProductBySlug('classic-tiramisu');
    expect(product?.slug).toBe('classic-tiramisu');
    expect(product?.product_customization_options).toHaveLength(1);
    const occurrences = capturedSelect.match(/product_customization_options\(/g) || [];
    expect(occurrences).toHaveLength(1);
  });
});
