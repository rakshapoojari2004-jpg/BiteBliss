import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ToastProvider } from '../context/ToastContext';
import { CartProvider } from '../context/CartContext';
import { WishlistProvider } from '../context/WishlistContext';
import { ProductCard } from '../components/storefront/ProductCard';
import { CartDrawer } from '../components/storefront/CartDrawer';
import { WishlistPage } from '../pages/storefront/WishlistPage';

const mockUseAuth = vi.fn();
vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('../context/StoreContext', () => ({
  useStore: () => ({
    settings: { store_name: 'Bite & Bliss', currency_symbol: '₹' },
  }),
}));

const SAMPLE_PRODUCT = {
  id: 'prod-101',
  name: 'Belgian Truffle Cake',
  slug: 'belgian-truffle-cake',
  short_description: 'Rich dark chocolate ganache cake.',
  selling_price: 999,
  mrp: 1200,
  discount_active: false,
  is_active: true,
  is_featured: true,
  is_bestseller: false,
  is_customizable: false,
  supports_photo_cake: false,
  category: { id: 'cat-1', name: 'Cakes', slug: 'cakes' },
  product_images: [],
  product_variants: [],
  inventory_items: [{ variant_id: null, track_inventory: true, available_quantity: 5, low_stock_threshold: 2, allow_backorder: false }],
  product_reviews: [],
};

vi.mock('../services/storefrontService', () => ({
  fetchPublicProducts: vi.fn(async () => [SAMPLE_PRODUCT]),
}));

function renderWithProviders(ui) {
  return render(
    <MemoryRouter initialEntries={['/shop']}>
      <ToastProvider>
        <CartProvider>
          <WishlistProvider>
            <Routes>
              <Route path="/login" element={<div>Sign In Required View</div>} />
              <Route path="*" element={ui} />
            </Routes>
            <CartDrawer />
          </WishlistProvider>
        </CartProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

describe('ProductCard Like & Add to Bag', () => {
  beforeEach(() => {
    localStorage.clear();
    mockUseAuth.mockReturnValue({
      isAuthenticated: false,
      user: null,
      customerProfile: null,
    });
  });

  it('blocks logged-out users from liking or adding to bag and redirects to /login', async () => {
    const { rerender } = renderWithProviders(<ProductCard product={SAMPLE_PRODUCT} />);
    const likeBtn = screen.getByRole('button', { name: /save belgian truffle cake to wishlist/i });
    fireEvent.click(likeBtn);

    await waitFor(() => {
      expect(screen.getByText('Sign In Required View')).toBeInTheDocument();
    });
    expect(localStorage.getItem('bb_user_wishlist_v1_cust-1')).toBeNull();

    render(
      <MemoryRouter initialEntries={['/shop']}>
        <ToastProvider>
          <CartProvider>
            <WishlistProvider>
              <Routes>
                <Route path="/login" element={<div>Login Gate</div>} />
                <Route path="*" element={<ProductCard product={SAMPLE_PRODUCT} />} />
              </Routes>
              <CartDrawer />
            </WishlistProvider>
          </CartProvider>
        </ToastProvider>
      </MemoryRouter>
    );
    const addBtn = screen.getByRole('button', { name: /add to bag/i });
    fireEvent.click(addBtn);

    await waitFor(() => {
      expect(screen.getByText('Login Gate')).toBeInTheDocument();
    });
    expect(screen.queryByRole('dialog', { name: /shopping bag/i })).not.toBeInTheDocument();
    expect(rerender).toBeDefined();
  });

  it('toggles wishlist state and displays toast feedback on Like click for authenticated users', async () => {
    mockUseAuth.mockReturnValue({
      isAuthenticated: true,
      user: { id: 'cust-1' },
      customerProfile: null,
    });
    renderWithProviders(<ProductCard product={SAMPLE_PRODUCT} />);
    const likeBtn = screen.getByRole('button', { name: /save belgian truffle cake to wishlist/i });
    expect(likeBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(likeBtn);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /remove belgian truffle cake from wishlist/i })).toHaveAttribute('aria-pressed', 'true');
    });
    expect(JSON.parse(localStorage.getItem('bb_user_wishlist_v1_cust-1'))).toEqual(['prod-101']);
  });

  it('adds product to bag and opens CartDrawer on Add to Bag click for authenticated users', async () => {
    mockUseAuth.mockReturnValue({
      isAuthenticated: true,
      user: { id: 'cust-1' },
      customerProfile: null,
    });
    renderWithProviders(<ProductCard product={SAMPLE_PRODUCT} />);
    const addBtn = screen.getByRole('button', { name: /add to bag/i });

    fireEvent.click(addBtn);

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /shopping bag/i })).toBeInTheDocument();
    });
    expect(screen.getByText('Estimated Subtotal')).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('bb_user_cart_v1_cust-1'))).toHaveLength(1);
  });

  it('shows liked product on WishlistPage for authenticated users when using per-user browser storage', async () => {
    mockUseAuth.mockReturnValue({
      isAuthenticated: true,
      user: { id: 'cust-1' },
      customerProfile: null,
    });
    localStorage.setItem('bb_user_wishlist_v1_cust-1', JSON.stringify(['prod-101']));
    renderWithProviders(<WishlistPage />);

    await waitFor(() => {
      expect(screen.getByText('Belgian Truffle Cake')).toBeInTheDocument();
    });
  });

  it('requires option selection on ProductCard when a product has required customization options even if is_customizable is false', async () => {
    mockUseAuth.mockReturnValue({
      isAuthenticated: true,
      user: { id: 'cust-1' },
      customerProfile: null,
    });
    const brownieProduct = {
      ...SAMPLE_PRODUCT,
      id: 'prod-brownie',
      name: 'Chocolate Brownies',
      slug: 'chocolate-brownies',
      is_customizable: false,
      product_customization_options: [
        {
          id: 'opt-1',
          option_key: 'choose_brownie_flavour',
          option_label: 'Choose Brownie Flavour',
          field_type: 'select',
          is_required: true,
          is_active: true,
          choices_json: ['Classic Chocolate', 'Walnut', 'Double Chocolate'],
        },
      ],
    };

    render(
      <MemoryRouter initialEntries={['/shop']}>
        <ToastProvider>
          <CartProvider>
            <WishlistProvider>
              <Routes>
                <Route path="/product/:slug" element={<div>Product Options Page</div>} />
                <Route path="*" element={<ProductCard product={brownieProduct} />} />
              </Routes>
              <CartDrawer />
            </WishlistProvider>
          </CartProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    const selectBtn = screen.getByRole('button', { name: /select options/i });
    fireEvent.click(selectBtn);

    await waitFor(() => {
      expect(screen.getByText('Product Options Page')).toBeInTheDocument();
    });
    expect(localStorage.getItem('bb_user_cart_v1_cust-1')).toBeNull();
  });
});
