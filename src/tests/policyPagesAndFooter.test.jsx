import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { Footer } from '../components/storefront/Footer';
import { PrivacyPolicyPage } from '../pages/storefront/PrivacyPolicyPage';
import { TermsAndConditionsPage } from '../pages/storefront/TermsAndConditionsPage';
import { RefundPolicyPage } from '../pages/storefront/RefundPolicyPage';
import { ShippingDeliveryPolicyPage } from '../pages/storefront/ShippingDeliveryPolicyPage';
import { ContactUsPage } from '../pages/storefront/ContactUsPage';

const mockUseStore = vi.fn();
const mockFetchDelivery = vi.fn();

vi.mock('../context/StoreContext', () => ({
  useStore: () => mockUseStore(),
}));

vi.mock('../services/storefrontService', () => ({
  fetchPublicDeliveryConfig: (...args) => mockFetchDelivery(...args),
  subscribeNewsletter: vi.fn(),
}));

function renderFooterWithPolicyRoutes(initialEntry = '/') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/" element={<div>Home</div>} />
        <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
        <Route path="/terms" element={<TermsAndConditionsPage />} />
        <Route path="/refund-policy" element={<RefundPolicyPage />} />
        <Route path="/shipping-policy" element={<ShippingDeliveryPolicyPage />} />
        <Route path="/delivery-info" element={<ShippingDeliveryPolicyPage />} />
        <Route path="/contact-us" element={<ContactUsPage />} />
      </Routes>
      <Footer />
    </MemoryRouter>
  );
}

describe('Footer & Five Compliance / Support Pages', () => {
  beforeEach(() => {
    window.scrollTo = vi.fn();
    mockFetchDelivery.mockResolvedValue({ zones: [], slots: [] });
    mockUseStore.mockReturnValue({
      topCategories: [{ id: 'cat-1', name: 'Cakes', slug: 'cakes' }],
      settings: {
        store_name: 'Bite & Bliss',
        legal_business_name: null,
        contact_email: null,
        contact_phone: null,
        business_address: null,
        city: null,
        state: null,
        postal_code: null,
        country: 'India',
        currency_code: 'INR',
        currency_symbol: '₹',
        is_gst_registered: false,
        gstin: null,
        fssai_number: null,
        pickup_enabled: false,
        default_cutoff_hours: 2,
      },
    });
  });

  it('renders all five required policy and contact links in the footer with correct targets', () => {
    renderFooterWithPolicyRoutes('/');

    const policyNavLinks = [
      { label: 'Privacy Policy', href: '/privacy-policy' },
      { label: 'Terms & Conditions', href: '/terms' },
      { label: 'Refund & Cancellation Policy', href: '/refund-policy' },
      { label: 'Shipping & Delivery Policy', href: '/shipping-policy' },
      { label: 'Contact Us', href: '/contact-us' },
    ];

    for (const item of policyNavLinks) {
      const links = screen.getAllByRole('link', { name: item.label });
      expect(links.length).toBeGreaterThanOrEqual(1);
      expect(links.some((a) => a.getAttribute('href') === item.href)).toBe(true);
    }
  });

  it('navigates from Footer to each of the five pages and renders clear placeholders when merchant details are missing', async () => {
    renderFooterWithPolicyRoutes('/');

    // 1. Privacy Policy
    fireEvent.click(screen.getAllByRole('link', { name: 'Privacy Policy' })[0]);
    expect(screen.getByRole('heading', { level: 1, name: 'Privacy Policy' })).toBeInTheDocument();
    expect(screen.getAllByText(/Razorpay/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/\[Legal Business Name — Update in Admin Settings\]/).length).toBeGreaterThanOrEqual(1);

    // 2. Terms & Conditions
    fireEvent.click(screen.getAllByRole('link', { name: 'Terms & Conditions' })[0]);
    expect(screen.getByRole('heading', { level: 1, name: 'Terms & Conditions' })).toBeInTheDocument();
    expect(screen.getByText(/Acceptance of Terms & Merchant Identity/i)).toBeInTheDocument();

    // 3. Refund & Cancellation Policy
    fireEvent.click(screen.getAllByRole('link', { name: 'Refund & Cancellation Policy' })[0]);
    expect(screen.getByRole('heading', { level: 1, name: 'Refund & Cancellation Policy' })).toBeInTheDocument();
    expect(screen.getByText(/\[Cancellation Cut-Off Policy/i)).toBeInTheDocument();

    // 4. Shipping & Delivery Policy
    fireEvent.click(screen.getAllByRole('link', { name: 'Shipping & Delivery Policy' })[0]);
    expect(screen.getByRole('heading', { level: 1, name: 'Shipping & Delivery Policy' })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText(/No delivery zones published yet/i)).toBeInTheDocument();
    });

    // 5. Contact Us
    fireEvent.click(screen.getAllByRole('link', { name: 'Contact Us' })[0]);
    expect(screen.getByRole('heading', { level: 1, name: 'Contact Us' })).toBeInTheDocument();
    expect(screen.getByText(/\[Support Email — Update in Admin Settings\]/i)).toBeInTheDocument();
    expect(screen.getByText(/\[Support Phone Number — Update in Admin Settings\]/i)).toBeInTheDocument();
  });

  it('displays live delivery zones, slots, and configured merchant contact details when present', async () => {
    mockFetchDelivery.mockResolvedValue({
      zones: [
        {
          id: 'z-1',
          zone_name: 'South Mumbai',
          city: 'Mumbai',
          postal_codes: ['400001', '400005'],
          delivery_charge: 120,
          free_delivery_above: 1500,
          min_order_amount: 500,
        },
      ],
      slots: [
        {
          id: 's-1',
          slot_label: 'Evening Celebration',
          start_time: '17:00:00',
          end_time: '20:00:00',
          cutoff_hours_before: 4,
        },
      ],
    });
    mockUseStore.mockReturnValue({
      topCategories: [],
      settings: {
        store_name: 'Bite & Bliss',
        legal_business_name: 'Bite & Bliss Patisserie Pvt Ltd',
        contact_email: 'care@bitebliss.example',
        contact_phone: '+91-9800000000',
        business_address: '12 Patisserie Lane',
        city: 'Mumbai',
        state: 'Maharashtra',
        postal_code: '400001',
        country: 'India',
        currency_symbol: '₹',
        pickup_enabled: true,
        pickup_address: '12 Patisserie Lane, Mumbai',
        default_cutoff_hours: 4,
      },
    });

    renderFooterWithPolicyRoutes('/shipping-policy');
    await waitFor(() => {
      expect(screen.getByText(/South Mumbai \(Mumbai\)/)).toBeInTheDocument();
      expect(screen.getByText(/Evening Celebration/)).toBeInTheDocument();
    });

    fireEvent.click(screen.getAllByRole('link', { name: 'Contact Us' })[0]);
    expect(screen.getAllByText('care@bitebliss.example').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('+91-9800000000').length).toBeGreaterThanOrEqual(1);
  });

  it('validates Contact Us support inquiry composer and copies formatted details', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    renderFooterWithPolicyRoutes('/contact-us');

    fireEvent.click(screen.getByRole('button', { name: /Copy Formatted Inquiry/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/Please fill in your name, email address, and message/i);

    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Aarav Mehta' } });
    fireEvent.change(document.getElementById('contact-email'), { target: { value: 'aarav@example.com' } });
    fireEvent.change(screen.getByLabelText(/Message/i), { target: { value: 'Checking eggless truffle cake availability.' } });
    fireEvent.click(screen.getByRole('button', { name: /Copy Formatted Inquiry/i }));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(expect.stringContaining('Aarav Mehta'));
      expect(screen.getByRole('status')).toHaveTextContent(/copied to clipboard/i);
    });
  });
});
