import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Heart, ShoppingBag, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useStore } from '../../context/StoreContext';
import { useToast } from '../../context/ToastContext';
import { useWishlist } from '../../context/WishlistContext';
import { fetchPublicProducts } from '../../services/storefrontService';
import { Button, EmptyState, LoadingState } from '../../components/common/UI';
import { formatCurrency, getErrorMessage } from '../../utils/formatters';
import { computeVariantAndProductPricing, getPrimaryImage, getProductAvailability } from '../../utils/pricing';

export function WishlistPage() {
  const { isAuthenticated } = useAuth();
  const { wishlistIds, wishlistRows, toggleWishlist, useDbWishlist, loading: wlLoading } = useWishlist();
  const { addItem } = useCart();
  const { settings } = useStore();
  const toast = useToast();
  const navigate = useNavigate();

  const [guestProducts, setGuestProducts] = useState([]);
  const [loadingGuest, setLoadingGuest] = useState(false);
  const symbol = settings?.currency_symbol || '₹';

  const loadGuest = useCallback(async () => {
    if (useDbWishlist || wishlistIds.length === 0) {
      setGuestProducts([]);
      return;
    }
    setLoadingGuest(true);
    try {
      const all = await fetchPublicProducts();
      setGuestProducts(all.filter((p) => wishlistIds.includes(p.id)));
    } catch {
      setGuestProducts([]);
    } finally {
      setLoadingGuest(false);
    }
  }, [useDbWishlist, wishlistIds]);

  useEffect(() => {
    document.title = `Wishlist — ${settings?.store_name || 'Bite & Bliss'}`;
    loadGuest();
  }, [loadGuest, settings?.store_name]);

  const savedProducts = useDbWishlist
    ? wishlistRows.map((r) => r.product).filter(Boolean)
    : guestProducts;

  const handleMoveToBag = async (product) => {
    const activeVars = (product.product_variants || []).filter((v) => v.is_active !== false);
    if (activeVars.length > 1 || product.is_customizable || product.supports_photo_cake) {
      navigate(`/product/${product.slug}`);
      return;
    }
    const defaultVar = activeVars[0] || null;
    try {
      await addItem({ product, variant: defaultVar, customizations: [], quantity: 1, openDrawer: true });
      await toggleWishlist(product.id);
      toast.success(`Moved "${product.name}" to your bag.`);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-14 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-4xl sm:text-5xl font-semibold text-ivory">Your Wishlist</h1>
          <p className="text-sm text-cream mt-1">
            {useDbWishlist
              ? 'Saved creations linked to your Bite & Bliss account.'
              : isAuthenticated
              ? 'Saved creations in your personal wishlist.'
              : 'Sign in to sync your saved creations across devices.'}
          </p>
        </div>
        {!isAuthenticated && (
          <Link to="/login" className="text-sm text-gold-light hover:underline">
            Sign in to save permanently →
          </Link>
        )}
      </div>

      {wlLoading || loadingGuest ? (
        <LoadingState message="Loading saved creations..." />
      ) : savedProducts.length === 0 ? (
        <EmptyState
          title="Your wishlist is empty"
          description="Tap the heart icon on any cake, pastry, or dessert to save it for later."
          action={
            <Button onClick={() => navigate('/shop')}>
              <Heart className="w-4 h-4" /> Explore Menu
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {savedProducts.map((product) => {
            const img = getPrimaryImage(product);
            const activeVars = (product.product_variants || []).filter((v) => v.is_active !== false);
            const defaultVar = activeVars.find((v) => v.is_available !== false) || activeVars[0] || null;
            const pricing = computeVariantAndProductPricing(product, defaultVar);
            const avail = getProductAvailability(product, defaultVar);

            return (
              <article
                key={product.id}
                className="rounded-xl bg-charcoal border border-gold-border/80 overflow-hidden flex flex-col shadow-panel"
              >
                <Link to={`/product/${product.slug}`} className="aspect-[4/5] bg-raised overflow-hidden block">
                  {img?.image_url ? (
                    <img src={img.image_url} alt={img.alt_text || product.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-taupe text-xs">Bite &amp; Bliss</div>
                  )}
                </Link>
                <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <Link to={`/product/${product.slug}`} className="font-serif text-xl text-ivory hover:text-gold-light">
                      {product.name}
                    </Link>
                    <div className="flex items-baseline gap-2 mt-1 tabular-nums">
                      <span className="text-base font-semibold text-gold-light">
                        {formatCurrency(pricing.effectiveUnitPrice, symbol)}
                      </span>
                      {pricing.displayMrp && (
                        <span className="text-xs text-taupe line-through">
                          {formatCurrency(pricing.displayMrp, symbol)}
                        </span>
                      )}
                    </div>
                    <p className={`text-xs mt-1 ${avail.available ? 'text-success' : 'text-danger'}`}>
                      {avail.label}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      className="flex-1"
                      disabled={!avail.available}
                      onClick={() => handleMoveToBag(product)}
                    >
                      <ShoppingBag className="w-3.5 h-3.5" /> Move to Bag
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Remove ${product.name} from wishlist`}
                      className="text-danger"
                      onClick={() => toggleWishlist(product.id)}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
