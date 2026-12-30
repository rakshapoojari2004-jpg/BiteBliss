import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CheckoutPage } from '../pages/storefront/CheckoutPage';

const mockToast = {
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
};

const mockClearCart = vi.fn().mockResolvedValue(undefined);
const mockUpdateCustomizations = vi.fn().mockResolvedValue(undefined);
const mockNavigate = vi.fn();

const mockPreviewCheckoutTotals = vi.fn();
const mockPlaceCustomerOrder = vi.fn();
const mockCreateRazorpayOrder = vi.fn();
const mockVerifyRazorpayPayment = vi.fn();
const mockLoadRazorpayCheckoutScript = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

const mockAuthValue = {
  isAuthenticated: true,
  profile: { id: 'user-1', full_name: 'Ananya Sharma', email: 'ananya@example.com', phone: '9876543210' },
  customerProfile: { id: 'cust-1', full_name: 'Ananya Sharma', email: 'ananya@example.com', phone: '9876543210' },
};

let mockCartItems = [
  {
    id: 'cart-item-1',
    product_id: 'prod-1',
    variant_id: null,
    name: 'Belgian Chocolate Truffle',
    quantity: 1,
    unit_price: 850,
    line_subtotal: 850,
    customizations: [],
  },
];

const mockStoreValue = {
  settings: {
    store_name: 'Bite & Bliss',
    store_status: 'open',
    currency_symbol: '₹',
    cod_enabled: true,
    delivery_enabled: true,
    pickup_enabled: true,
    razorpay_enabled: true,
    razorpay_mode: 'live',
    razorpay_key_id: 'rzp_live_123456',
  },
};

vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockAuthValue,
}));

vi.mock('../context/CartContext', () => ({
  useCart: () => ({
    items: mockCartItems,
    clearCart: mockClearCart,
    updateCustomizations: mockUpdateCustomizations,
  }),
}));

vi.mock('../context/StoreContext', () => ({
  useStore: () => mockStoreValue,
}));

vi.mock('../context/ToastContext', () => ({
  useToast: () => mockToast,
}));

vi.mock('../services/customerService', () => ({
  fetchMyAddresses: vi.fn().mockResolvedValue([
    {
      id: 'addr-1',
      label: 'Home',
      recipient_name: 'Ananya Sharma',
      phone: '9876543210',
      address_line_1: '22 MG Road',
      city: 'Bengaluru',
      state: 'Karnataka',
      postal_code: '560001',
      is_default: true,
    },
  ]),
}));

vi.mock('../services/storefrontService', () => ({
  fetchPublicDeliveryConfig: vi.fn().mockResolvedValue({
    zones: [{ id: 'zone-1', zone_name: 'Central', city: 'Bengaluru', postal_codes: ['560001'], delivery_charge: 0 }],
    slots: [{ id: 'slot-1', slot_label: 'Morning', start_time: '09:00:00', end_time: '12:00:00' }],
  }),
}));

vi.mock('../services/checkoutService', () => ({
  buildRpcOrderItems: (items) => items.map((i) => ({ product_id: i.product_id, variant_id: i.variant_id, quantity: i.quantity, customizations: [] })),
  previewCheckoutTotals: (...args) => mockPreviewCheckoutTotals(...args),
  placeCustomerOrder: (...args) => mockPlaceCustomerOrder(...args),
}));

vi.mock('../services/paymentService', async () => {
  const actual = await vi.importActual('../services/paymentService');
  return {
    ...actual,
    createRazorpayOrder: (...args) => mockCreateRazorpayOrder(...args),
    verifyRazorpayPayment: (...args) => mockVerifyRazorpayPayment(...args),
    loadRazorpayCheckoutScript: (...args) => mockLoadRazorpayCheckoutScript(...args),
    reportRazorpayFailure: vi.fn().mockResolvedValue(null),
  };
});

describe('Checkout optional coupon & live Razorpay flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPreviewCheckoutTotals.mockImplementation(async ({ couponCode }) => {
      if (couponCode === 'BADCODE') {
        return {
          valid: false,
          errors: ['Coupon code is invalid or inactive.'],
          coupon: { valid: false, message: 'Coupon code is invalid or inactive.' },
          items: [{ product_id: 'prod-1', name: 'Belgian Chocolate Truffle', quantity: 1, line_subtotal: 850 }],
          subtotal_amount: 850,
          discount_amount: 0,
          delivery_charge: 0,
          delivery_zone: { id: 'zone-1', zone_name: 'Central', city: 'Bengaluru' },
          tax_applicable: false,
          tax_amount: 0,
          total_amount: 850,
        };
      }
      return {
        valid: true,
        errors: [],
        coupon: null,
        items: [{ product_id: 'prod-1', name: 'Belgian Chocolate Truffle', quantity: 1, line_subtotal: 850 }],
        subtotal_amount: 850,
        discount_amount: 0,
        delivery_charge: 0,
        delivery_zone: { id: 'zone-1', zone_name: 'Central', city: 'Bengaluru' },
        tax_applicable: false,
        tax_amount: 0,
        total_amount: 850,
      };
    });
  });

  it('marks coupon code as optional, clears invalid coupon when emptied, and places Razorpay live order without a coupon', async () => {
    const rzpOpenMock = vi.fn();
    let capturedRzpOpts = null;
    mockLoadRazorpayCheckoutScript.mockResolvedValue(function FakeRazorpay(opts) {
      capturedRzpOpts = opts;
      return { open: rzpOpenMock, on: vi.fn() };
    });
    mockCreateRazorpayOrder.mockResolvedValue({
      key_id: 'rzp_live_123456',
      razorpay_mode: 'live',
      razorpay_order_id: 'order_live_999',
      amount: 85000,
      currency: 'INR',
      order_id: 'ord-uuid-1',
      order_number: 'BB-20261230-LIVE1',
    });
    mockVerifyRazorpayPayment.mockResolvedValue({
      verified: true,
      order_id: 'ord-uuid-1',
      order_number: 'BB-20261230-LIVE1',
      order_status: 'placed',
      payment_status: 'paid',
      razorpay_payment_id: 'pay_live_999',
      total_amount: 850,
    });

    render(
      <MemoryRouter>
        <CheckoutPage />
      </MemoryRouter>
    );

    await screen.findByText(/Promo \/ Coupon Code/i);
    expect(screen.getByLabelText(/Promo \/ Coupon Code \(Optional\)/i)).toBeInTheDocument();
    expect(screen.getByText('Razorpay • Live')).toBeInTheDocument();

    // Clicking Apply with empty coupon should NOT produce an error
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(mockToast.error).not.toHaveBeenCalled();

    // Entering invalid coupon disables order, then clearing input restores it automatically
    const couponField = screen.getByLabelText(/Promo \/ Coupon Code/i);
    fireEvent.change(couponField, { target: { value: 'BADCODE' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    await screen.findByText(/Coupon code is invalid or inactive/i);

    fireEvent.change(couponField, { target: { value: '' } });
    await waitFor(() => {
      expect(screen.queryByText(/Coupon code is invalid or inactive/i)).not.toBeInTheDocument();
    });

    // Select Razorpay and pay without any coupon
    fireEvent.click(screen.getByLabelText(/Online Payment — Razorpay/i));
    const payBtn = screen.getByRole('button', { name: /Pay with Razorpay/i });
    await waitFor(() => expect(payBtn).not.toBeDisabled());
    fireEvent.click(payBtn);

    await waitFor(() => expect(mockCreateRazorpayOrder).toHaveBeenCalledTimes(1));
    expect(mockCreateRazorpayOrder.mock.calls[0][0].coupon_code).toBeNull();
    expect(rzpOpenMock).toHaveBeenCalledTimes(1);

    // Simulate Razorpay checkout success callback
    await capturedRzpOpts.handler({
      razorpay_order_id: 'order_live_999',
      razorpay_payment_id: 'pay_live_999',
      razorpay_signature: 'sig_live_999',
    });

    await waitFor(() => expect(mockVerifyRazorpayPayment).toHaveBeenCalledTimes(1));
    expect(mockClearCart).toHaveBeenCalledTimes(1);
    expect(mockNavigate).toHaveBeenCalledWith(
      '/order-confirmation',
      expect.objectContaining({ replace: true })
    );
  });

  it('allows selecting a missing required customization option inline on CheckoutPage', async () => {
    mockCartItems = [
      {
        id: 'cart-brownie-1',
        product_id: 'prod-brownie',
        variant_id: null,
        name: 'Chocolate Brownies',
        slug: 'chocolate-brownies',
        quantity: 1,
        unit_price: 150,
        line_subtotal: 150,
        customizations: [],
        product: {
          id: 'prod-brownie',
          name: 'Chocolate Brownies',
          product_customization_options: [
            {
              id: 'opt-1',
              option_key: 'choose_brownie_flavour',
              option_label: 'Choose Brownie Flavour',
              field_type: 'select',
              is_required: true,
              is_active: true,
              extra_price: 0,
              choices_json: ['Classic Chocolate', 'Walnut', 'Double Chocolate'],
            },
          ],
        },
      },
    ];

    render(
      <MemoryRouter>
        <CheckoutPage />
      </MemoryRouter>
    );

    await screen.findByText(/Required option missing for Chocolate Brownies/i);
    const select = screen.getByLabelText(/Choose Brownie Flavour/i);
    fireEvent.change(select, { target: { value: 'Walnut' } });

    await waitFor(() => {
      expect(mockUpdateCustomizations).toHaveBeenCalledWith('cart-brownie-1', [
        {
          option_key: 'choose_brownie_flavour',
          option_label: 'Choose Brownie Flavour',
          value: 'Walnut',
        },
      ]);
    });
  });
});
