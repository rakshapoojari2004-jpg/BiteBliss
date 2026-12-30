import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CakeSlice, Heart, ShoppingBag, Star } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useWishlist } from '../../context/WishlistContext';
import { useToast } from '../../context/ToastContext';
import { useStore } from '../../context/StoreContext';
import { formatCurrency } from '../../utils/formatters';
import {
  computeVariantAndProductPricing,
  getPrimaryImage,
  getProductAvailability,
  getProductRatingSummary,
} from '../../utils/pricing';

export function ProductCard({ product }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated } = useAuth();
  const { addItem } = useCart();
  const { isWishlisted, toggleWishlist } = useWishlist();
  const { settings } = useStore();
  const toast = useToast();
  const [adding, setAdding] = useState(false);

  if (!product) return null;

  const symbol = settings?.currency_symbol || '₹';
  const activeVariants = (product.product_variants || []).filter((v) => v.is_active !== false);
  const defaultVariant =
    activeVariants.find((v) => v.is_available !== false && getProductAvailability(product, v).available) ||
    activeVariants.find((v) => v.is_available !== false) ||
    activeVariants[0] ||
    null;
  const pricing = computeVariantAndProductPricing(product, defaultVariant, 0);
  const availability = getProductAvailability(product, defaultVariant);
  const primaryImg = getPrimaryImage(product);
  const ratingSummary = getProductRatingSummary(product);
  const wishlisted = isWishlisted(product.id);

  const hasRequiredCustomOption = (product.product_customization_options || []).some(
    (o) => o.is_active !== false && o.is_required
  );
  const requiresOptionSelection =
    activeVariants.length > 1 || product.is_customizable || product.supports_photo_cake || hasRequiredCustomOption;

  const handleQuickAdd = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!availability.available) return;

    if (requiresOptionSelection) {
      navigate(`/product/${product.slug}`);
      return;
    }

    if (!isAuthenticated) {
      toast.info('Please sign in to add items to your bag.');
      navigate('/login', { state: { from: location } });
      return;
    }

    setAdding(true);
    try {
      await addItem({
        product,
        variant: defaultVariant,
        customizations: [],
        quantity: 1,
        openDrawer: true,
      });
      toast.success(`Added "${product.name}" to your bag.`);
    } catch (err) {
      toast.error(err.message || 'Could not add item to bag.');
    } finally {
      setAdding(false);
    }
  };

  const handleWishlist = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isAuthenticated) {
      toast.info('Please sign in to like or save products.');
      navigate('/login', { state: { from: location } });
      return;
    }
    try {
      const added = await toggleWishlist(product.id);
      toast.success(added ? `Saved "${product.name}" to wishlist.` : `Removed "${product.name}" from wishlist.`);
    } catch (err) {
      toast.error(err.message || 'Unable to update wishlist.');
    }
  };

  let topBadge = null;
  if (!availability.available) {
    topBadge = { label: availability.label, tone: 'bg-midnight/90 text-danger border-danger/50' };
  } else if (product.is_bestseller) {
    topBadge = { label: 'Bestseller', tone: 'bg-midnight/90 text-gold-light border-gold/50' };
  } else if (product.is_featured) {
    topBadge = { label: 'Signature', tone: 'bg-midnight/90 text-ivory border-gold-border' };
  }

  return (
    <article className="group flex flex-col rounded-xl bg-charcoal border border-gold-border/80 hover:border-gold/70 transition-colors duration-200 overflow-hidden shadow-panel">
      <div className="relative aspect-[4/5] bg-raised overflow-hidden">
        <Link to={`/product/${product.slug}`} className="block w-full h-full" aria-label={`View ${product.name}`}>
          {primaryImg?.image_url ? (
            <img
              src={primaryImg.image_url}
              alt={primaryImg.alt_text || product.name}
              loading="lazy"
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-taupe gap-2 bg-gradient-to-b from-raised to-midnight">
              <CakeSlice className="w-10 h-10 text-gold-antique/70" aria-hidden="true" />
              <span className="text-xs tracking-wider uppercase">Bite &amp; Bliss</span>
            </div>
          )}
        </Link>

        {topBadge && (
          <span
            className={`absolute top-3 left-3 px-2.5 py-1 rounded text-[11px] font-medium uppercase tracking-wider border backdrop-blur-sm ${topBadge.tone}`}
          >
            {topBadge.label}
          </span>
        )}

        {pricing.hasDiscount && pricing.discountPercent > 0 && (
          <span className="absolute bottom-3 left-3 px-2 py-0.5 rounded bg-gold text-midnight text-[11px] font-semibold tabular-nums">
            {pricing.discountPercent}% OFF
          </span>
        )}

        <button
          type="button"
          onClick={handleWishlist}
          aria-pressed={wishlisted}
          aria-label={wishlisted ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          className={`absolute z-10 top-3 right-3 w-10 h-10 rounded-full flex items-center justify-center border backdrop-blur-sm transition-colors ${
            wishlisted
              ? 'bg-gold text-midnight border-gold'
              : 'bg-midnight/80 text-ivory border-gold-border hover:border-gold hover:text-gold-light'
          }`}
        >
          <Heart className={`w-4 h-4 ${wishlisted ? 'fill-current' : ''}`} />
        </button>
      </div>

      <div className="flex-1 flex flex-col p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 text-[11px] uppercase tracking-[0.14em] text-taupe mb-1">
          <span className="truncate">{product.category?.name || 'Patisserie'}</span>
          {ratingSummary.count > 0 && (
            <span className="inline-flex items-center gap-1 text-gold-light shrink-0 tabular-nums">
              <Star className="w-3 h-3 fill-current" aria-hidden="true" />
              {ratingSummary.average} ({ratingSummary.count})
            </span>
          )}
        </div>

        <Link
          to={`/product/${product.slug}`}
          className="font-serif text-xl font-semibold text-ivory group-hover:text-gold-light transition-colors line-clamp-1"
        >
          {product.name}
        </Link>

        {product.short_description && (
          <p className="text-xs text-cream/90 mt-1 line-clamp-2 leading-relaxed">{product.short_description}</p>
        )}

        <div className="mt-auto pt-4 space-y-3">
          <div className="flex items-baseline justify-between gap-2 flex-wrap">
            <div className="flex items-baseline gap-2 tabular-nums">
              <span className="text-lg font-semibold text-gold-light">
                {activeVariants.length > 1 ? 'From ' : ''}
                {formatCurrency(pricing.effectiveUnitPrice, symbol)}
              </span>
              {pricing.displayMrp && (
                <span className="text-xs text-taupe line-through">
                  {formatCurrency(pricing.displayMrp, symbol)}
                </span>
              )}
            </div>
            <span
              className={`text-[11px] font-medium ${
                availability.status === 'out_of_stock' || availability.status === 'unavailable'
                  ? 'text-danger'
                  : availability.status === 'low_stock'
                  ? 'text-warning'
                  : 'text-success'
              }`}
            >
              {availability.label}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Link
              to={`/product/${product.slug}`}
              className="inline-flex items-center justify-center h-11 px-3 rounded-[5px] border border-gold-border bg-raised text-xs font-medium text-ivory hover:border-gold hover:text-gold-light transition-colors"
            >
              View Details
            </Link>
            <button
              type="button"
              onClick={handleQuickAdd}
              disabled={!availability.available || adding}
              className="inline-flex items-center justify-center gap-1.5 h-11 px-3 rounded-[5px] bg-gold text-midnight text-xs font-semibold hover:bg-gold-light active:bg-gold-antique disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
            >
              <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
              {!availability.available ? 'Sold Out' : requiresOptionSelection ? 'Select Options' : adding ? 'Adding...' : 'Add to Bag'}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
