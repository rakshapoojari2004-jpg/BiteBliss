import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '../context/ToastContext';
import { CartProvider } from '../context/CartContext';
import { WishlistProvider } from '../context/WishlistContext';
import { ProductCard } from '../components/storefront/ProductCard';
import { CartDrawer } from '../components/storefront/CartDrawer';
import { WishlistPage } from '../pages/storefront/WishlistPage';

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    isAuthenticated: false,
    customerProfile: null,
  }),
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
    <MemoryRouter>
      <ToastProvider>
        <CartProvider>
          <WishlistProvider>
            {ui}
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
  });

  it('toggles wishlist state and displays toast feedback on Like click', async () => {
    renderWithProviders(<ProductCard product={SAMPLE_PRODUCT} />);
    const likeBtn = screen.getByRole('button', { name: /save belgian truffle cake to wishlist/i });
    expect(likeBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(likeBtn);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /remove belgian truffle cake from wishlist/i })).toHaveAttribute('aria-pressed', 'true');
    });
    expect(JSON.parse(localStorage.getItem('bb_guest_wishlist_v1'))).toEqual(['prod-101']);
  });

  it('adds product to bag and opens CartDrawer on Add to Bag click', async () => {
    renderWithProviders(<ProductCard product={SAMPLE_PRODUCT} />);
    const addBtn = screen.getByRole('button', { name: /add to bag/i });

    fireEvent.click(addBtn);

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /shopping bag/i })).toBeInTheDocument();
    });
    expect(screen.getByText('Estimated Subtotal')).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('bb_guest_cart_v1'))).toHaveLength(1);
  });

  it('shows liked product on WishlistPage when falling back to browser storage', async () => {
    localStorage.setItem('bb_guest_wishlist_v1', JSON.stringify(['prod-101']));
    renderWithProviders(<WishlistPage />);

    await waitFor(() => {
      expect(screen.getByText('Belgian Truffle Cake')).toBeInTheDocument();
    });
  });
});
