import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  CakeSlice,
  Check,
  Copy,
  Gift,
  Heart,
  Quote,
  ShoppingBag,
  Sparkles,
  Star,
  Truck,
} from 'lucide-react';
import emblemImg from '../../assets/emblem.png';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useStore } from '../../context/StoreContext';
import { useToast } from '../../context/ToastContext';
import { useWishlist } from '../../context/WishlistContext';
import {
  fetchProductReviews,
  fetchPublicBanners,
  fetchPublicCollections,
  fetchPublicOffers,
  fetchPublicProducts,
} from '../../services/storefrontService';
import { ErrorBanner } from '../../components/common/UI';
import { ProductCard } from '../../components/storefront/ProductCard';
import { formatCurrency, formatDate, getErrorMessage } from '../../utils/formatters';
import { computeVariantAndProductPricing, getPrimaryImage, getProductAvailability } from '../../utils/pricing';

export function HomePage() {
  const { user, isAuthenticated } = useAuth();
  const { addItem } = useCart();
  const { isWishlisted, toggleWishlist } = useWishlist();
  const { settings, topCategories } = useStore();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [products, setProducts] = useState([]);
  const [banners, setBanners] = useState([]);
  const [collections, setCollections] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedCode, setCopiedCode] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [prods, banns, cols, offers, revs] = await Promise.all([
        fetchPublicProducts(),
        fetchPublicBanners(),
        fetchPublicCollections().catch(() => []),
        fetchPublicOffers().catch(() => ({ coupons: [] })),
        fetchProductReviews(null).catch(() => []),
      ]);
      setProducts(prods);
      setBanners(banns);
      setCollections(cols);
      setCoupons(offers.coupons || []);
      setReviews(revs);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load storefront creations right now.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = `${settings?.store_name || 'Bite & Bliss'} — Luxury Patisserie`;
    load();
  }, [load, settings?.store_name, user?.id]);

  const symbol = settings?.currency_symbol || '₹';
  const heroBanner = banners.find((b) => b.placement === 'hero') || null;
  const promoBanners = banners.filter((b) => b.placement === 'promo' || b.placement === 'occasion' || !b.placement);

  const featuredProducts = products.filter((p) => p.is_featured);
  const bestsellerProducts = products.filter((p) => p.is_bestseller);
  const specialHighlight = featuredProducts[0] || products[0] || null;
  const specialImg = specialHighlight ? getPrimaryImage(specialHighlight) : null;
  const specialVariants = (specialHighlight?.product_variants || []).filter((v) => v.is_active !== false);
  const specialDefaultVariant =
    specialVariants.find((v) => v.is_available !== false && getProductAvailability(specialHighlight, v).available) ||
    specialVariants.find((v) => v.is_available !== false) ||
    specialVariants[0] ||
    null;
  const specialPricing = specialHighlight ? computeVariantAndProductPricing(specialHighlight, specialDefaultVariant) : null;
  const specialAvailability = specialHighlight ? getProductAvailability(specialHighlight, specialDefaultVariant) : null;
  const specialRequiresOptions =
    specialVariants.length > 1 || Boolean(specialHighlight?.is_customizable || specialHighlight?.supports_photo_cake);
  const specialWishlisted = specialHighlight ? isWishlisted(specialHighlight.id) : false;

  const heroImageUrl = heroBanner?.image_url || specialImg?.image_url || promoBanners[0]?.image_url || null;

  const handleSpotlightLike = async () => {
    if (!specialHighlight) return;
    if (!isAuthenticated) {
      toast.info('Please sign in to like or save products.');
      navigate('/login', { state: { from: location } });
      return;
    }
    try {
      const added = await toggleWishlist(specialHighlight.id);
      toast.success(added ? `Saved "${specialHighlight.name}" to wishlist.` : `Removed "${specialHighlight.name}" from wishlist.`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Unable to update wishlist.'));
    }
  };

  const handleSpotlightAdd = async () => {
    if (!specialHighlight || !specialAvailability?.available) return;
    if (specialRequiresOptions) {
      navigate(`/product/${specialHighlight.slug}`);
      return;
    }
    if (!isAuthenticated) {
      toast.info('Please sign in to add items to your bag.');
      navigate('/login', { state: { from: location } });
      return;
    }
    try {
      await addItem({
        product: specialHighlight,
        variant: specialDefaultVariant,
        customizations: [],
        quantity: 1,
        openDrawer: true,
      });
      toast.success(`Added "${specialHighlight.name}" to your bag.`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not add item to bag.'));
    }
  };

  const handleCopyCoupon = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      toast.success(`Coupon code ${code} copied.`);
      setTimeout(() => setCopiedCode(''), 2500);
    } catch {
      toast.info(`Use code ${code} at checkout.`);
    }
  };

  return (
    <div>
      {error && (
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-6">
          <ErrorBanner message={error} onRetry={load} />
        </div>
      )}

      {/* HERO + FEATURED HIGHLIGHT RAIL */}
      <section className="border-b border-gold-border/60 bg-gradient-to-b from-[#050505] via-midnight to-charcoal/40">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-14 lg:py-16">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-stretch">
            {/* Primary Hero Card */}
            <div className="xl:col-span-8 relative rounded-2xl overflow-hidden bg-charcoal border border-gold-border/80 shadow-panel min-h-[460px] sm:min-h-[560px] flex items-end">
              {heroImageUrl ? (
                <>
                  <img
                    src={heroImageUrl}
                    alt={heroBanner?.alt_text || specialHighlight?.name || 'Bite & Bliss signature patisserie creation'}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  <div
                    className="absolute inset-0 bg-gradient-to-t from-[#080807] via-[#080807]/75 to-[#080807]/25"
                    aria-hidden="true"
                  />
                </>
              ) : (
                <div
                  className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(201,164,92,0.16),transparent_55%)]"
                  aria-hidden="true"
                />
              )}

              <div className="relative z-10 p-6 sm:p-10 lg:p-12 max-w-2xl space-y-5">
                <div className="inline-flex items-center gap-2.5 px-3 py-1 rounded-full bg-midnight/85 border border-gold/40 text-[11px] uppercase tracking-[0.2em] text-gold-light">
                  <Sparkles className="w-3.5 h-3.5 text-gold" aria-hidden="true" />
                  <span>{settings?.store_name || 'Bite & Bliss'} Patisserie</span>
                </div>

                <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-semibold text-ivory leading-[1.06]">
                  {heroBanner?.title || 'Artisanal Cakes & Desserts, Crafted to Celebrate'}
                </h1>

                <p className="text-sm sm:text-base text-cream leading-relaxed max-w-xl">
                  {heroBanner?.short_description ||
                    settings?.brand_description ||
                    'Explore signature celebration cakes, layered pastries, cupcakes, and indulgent brownies baked in small batches.'}
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <Link
                    to={heroBanner?.link_destination || '/shop'}
                    className="inline-flex items-center justify-center gap-2 h-12 px-7 rounded-[5px] bg-gold text-midnight text-sm font-semibold hover:bg-gold-light active:bg-gold-antique transition-colors"
                  >
                    Shop Now <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                  <Link
                    to="/collections"
                    className="inline-flex items-center justify-center gap-2 h-12 px-6 rounded-[5px] bg-midnight/80 text-ivory border border-gold-border hover:border-gold hover:text-gold-light text-sm font-medium transition-colors"
                  >
                    Explore Collections
                  </Link>
                </div>
              </div>
            </div>

            {/* Right Rail: Signature Special / Atelier Card */}
            <aside className="xl:col-span-4 rounded-2xl bg-raised border border-gold-border/90 p-6 sm:p-7 flex flex-col justify-between shadow-panel">
              {specialHighlight ? (
                <div className="flex flex-col h-full justify-between gap-5">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="text-[11px] uppercase tracking-[0.2em] text-gold font-semibold">
                        {specialHighlight.is_bestseller
                          ? 'Bestseller'
                          : specialHighlight.is_featured
                          ? 'Signature'
                          : 'Atelier Highlight'}
                      </span>
                      {specialAvailability && (
                        <span
                          className={`text-xs font-medium ${
                            specialAvailability.status === 'out_of_stock' || specialAvailability.status === 'unavailable'
                              ? 'text-danger'
                              : specialAvailability.status === 'low_stock'
                              ? 'text-warning'
                              : 'text-success'
                          }`}
                        >
                          {specialAvailability.label}
                        </span>
                      )}
                    </div>
                    <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-charcoal border border-gold-border/60 mb-4">
                      <Link to={`/product/${specialHighlight.slug}`} className="block w-full h-full">
                        {specialImg?.image_url ? (
                          <img
                            src={specialImg.image_url}
                            alt={specialImg.alt_text || specialHighlight.name}
                            className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-300"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-taupe">
                            <CakeSlice className="w-10 h-10 text-gold-antique" />
                          </div>
                        )}
                      </Link>
                      {specialPricing?.hasDiscount && specialPricing.discountPercent > 0 && (
                        <span className="absolute bottom-3 left-3 px-2.5 py-0.5 rounded bg-gold text-midnight text-[11px] font-semibold tabular-nums">
                          {specialPricing.discountPercent}% OFF
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={handleSpotlightLike}
                        aria-pressed={specialWishlisted}
                        aria-label={specialWishlisted ? `Remove ${specialHighlight.name} from wishlist` : `Save ${specialHighlight.name} to wishlist`}
                        className={`absolute top-3 right-3 w-10 h-10 rounded-full flex items-center justify-center border backdrop-blur-sm transition-colors ${
                          specialWishlisted
                            ? 'bg-gold text-midnight border-gold'
                            : 'bg-midnight/80 text-ivory border-gold-border hover:border-gold hover:text-gold-light'
                        }`}
                      >
                        <Heart className={`w-4 h-4 ${specialWishlisted ? 'fill-current' : ''}`} />
                      </button>
                    </div>
                    <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-ivory">
                      {specialHighlight.name}
                    </h2>
                    {specialHighlight.short_description && (
                      <p className="text-sm text-cream mt-2 line-clamp-3 leading-relaxed">
                        {specialHighlight.short_description}
                      </p>
                    )}
                  </div>

                  <div className="pt-4 border-t border-gold-border/60 space-y-4">
                    {specialPricing && (
                      <div className="flex items-baseline gap-2.5 tabular-nums">
                        <span className="text-2xl font-semibold text-gold-light">
                          {formatCurrency(specialPricing.effectiveUnitPrice, symbol)}
                        </span>
                        {specialPricing.displayMrp && (
                          <span className="text-sm text-taupe line-through">
                            {formatCurrency(specialPricing.displayMrp, symbol)}
                          </span>
                        )}
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-2.5">
                      <Link
                        to={`/product/${specialHighlight.slug}`}
                        className="inline-flex items-center justify-center h-11 px-3 rounded-[5px] border border-gold-border bg-charcoal text-xs font-medium text-ivory hover:border-gold hover:text-gold-light transition-colors"
                      >
                        View Details
                      </Link>
                      <button
                        type="button"
                        onClick={handleSpotlightAdd}
                        disabled={!specialAvailability?.available}
                        className="inline-flex items-center justify-center gap-1.5 h-11 px-3 rounded-[5px] bg-gold text-midnight text-xs font-semibold hover:bg-gold-light disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                        {!specialAvailability?.available ? 'Sold Out' : specialRequiresOptions ? 'Select Options' : 'Add to Bag'}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center text-center h-full py-8 space-y-4">
                  <div className="w-24 h-24 rounded-full overflow-hidden border-2 border-gold/80 bg-midnight shadow-gold">
                    <img
                      src={settings?.logo_url || emblemImg}
                      alt="Bite & Bliss emblem"
                      className="w-full h-full object-cover scale-110"
                    />
                  </div>
                  <div className="space-y-2">
                    <p className="text-[11px] uppercase tracking-[0.2em] text-gold">Midnight Gold Atelier</p>
                    <h2 className="font-serif text-3xl text-ivory">Sweet Moments, Made Special</h2>
                    <p className="text-sm text-cream leading-relaxed">
                      Our patisserie menu is being curated in the Admin Atelier. Check back soon or browse our categories.
                    </p>
                  </div>
                  <Link
                    to="/shop"
                    className="inline-flex items-center gap-2 text-sm text-gold-light hover:underline"
                  >
                    Visit Catalogue <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              )}
            </aside>
          </div>
        </div>
      </section>

      {/* SHOP BY CATEGORY */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-14 sm:py-16">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-gold font-semibold">Curated Menu</p>
            <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-ivory mt-1">Shop by Category</h2>
          </div>
          <Link to="/shop" className="inline-flex items-center gap-1.5 text-sm text-gold-light hover:text-gold">
            View Full Catalogue <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {loading && topCategories.length === 0 ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-56 rounded-xl bg-charcoal border border-gold-border/50 animate-pulse" />
            ))}
          </div>
        ) : topCategories.length === 0 ? (
          <div className="rounded-xl bg-charcoal border border-dashed border-gold-border p-8 text-center">
            <p className="font-serif text-xl text-ivory">Categories will appear here once published</p>
            <p className="text-sm text-taupe mt-1">
              Active bakery categories (Cakes, Pastries, Cupcakes, Brownies, Desserts) load directly from the store catalogue.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 sm:gap-5">
            {topCategories.map((cat) => (
              <Link
                key={cat.id}
                to={`/category/${cat.slug}`}
                className="group rounded-xl bg-charcoal border border-gold-border/80 hover:border-gold overflow-hidden transition-colors flex flex-col"
              >
                <div className="aspect-[4/3] bg-raised overflow-hidden">
                  {cat.image_url ? (
                    <img
                      src={cat.image_url}
                      alt={cat.name}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-gradient-to-b from-raised to-midnight">
                      <CakeSlice className="w-8 h-8 text-gold-antique/80" aria-hidden="true" />
                    </div>
                  )}
                </div>
                <div className="p-4 text-center">
                  <h3 className="font-serif text-xl font-semibold text-ivory group-hover:text-gold-light transition-colors">
                    {cat.name}
                  </h3>
                  {cat.description && (
                    <p className="text-xs text-taupe mt-1 line-clamp-2">{cat.description}</p>
                  )}
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* FEATURED / PATISSERIE MENU */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-14 border-t border-gold-border/40">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-gold font-semibold">Signature Creations</p>
            <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-ivory mt-1">
              Patisserie Menu
            </h2>
          </div>
          <Link to="/shop" className="inline-flex items-center gap-1.5 text-sm text-gold-light hover:text-gold">
            Browse All <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-[420px] rounded-xl bg-charcoal border border-gold-border/50 animate-pulse" />
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="rounded-xl bg-charcoal border border-dashed border-gold-border p-10 text-center space-y-2">
            <CakeSlice className="w-9 h-9 text-gold-antique mx-auto" aria-hidden="true" />
            <h3 className="font-serif text-2xl text-ivory">No active desserts published yet</h3>
            <p className="text-sm text-cream max-w-md mx-auto">
              Products added and marked active in the Bite &amp; Bliss Admin Atelier will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[...featuredProducts, ...products.filter((p) => !p.is_featured)].slice(0, 12).map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>

      {/* BESTSELLERS (ONLY SHOWN WHEN MARKED IN ADMIN) */}
      {bestsellerProducts.length > 0 && (
        <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-14 border-t border-gold-border/40">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-[11px] uppercase tracking-[0.2em] text-gold font-semibold">Most Loved</p>
              <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-ivory mt-1">Bestsellers</h2>
            </div>
            <Link to="/shop?sort=bestsellers" className="inline-flex items-center gap-1.5 text-sm text-gold-light hover:text-gold">
              Shop Bestsellers <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {bestsellerProducts.slice(0, 4).map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      )}

      {/* ACTIVE PROMOTIONS & COLLECTIONS */}
      {(promoBanners.length > 0 || coupons.length > 0 || collections.length > 0) && (
        <section className="bg-charcoal/50 border-y border-gold-border/50 py-14 sm:py-16">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 space-y-12">
            {promoBanners.length > 0 && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {promoBanners.slice(0, 2).map((b) => (
                  <div
                    key={b.id}
                    className="rounded-2xl bg-raised border border-gold-border overflow-hidden grid grid-cols-1 sm:grid-cols-5 shadow-panel"
                  >
                    {b.image_url && (
                      <div className="sm:col-span-2 min-h-[200px] bg-midnight">
                        <img src={b.image_url} alt={b.alt_text || b.title} loading="lazy" className="w-full h-full object-cover" />
                      </div>
                    )}
                    <div className={`${b.image_url ? 'sm:col-span-3' : 'sm:col-span-5'} p-6 sm:p-8 flex flex-col justify-between gap-4`}>
                      <div>
                        <p className="text-[11px] uppercase tracking-[0.2em] text-gold font-semibold">
                          {b.placement === 'occasion' ? 'Special Occasion' : 'Seasonal Promotion'}
                        </p>
                        <h3 className="font-serif text-2xl sm:text-3xl text-ivory mt-1">{b.title}</h3>
                        {b.short_description && <p className="text-sm text-cream mt-2 leading-relaxed">{b.short_description}</p>}
                        {b.end_at && (
                          <p className="text-xs text-taupe mt-2">Valid until {formatDate(b.end_at)}</p>
                        )}
                      </div>
                      <div>
                        <Link
                          to={b.link_destination || '/shop'}
                          className="inline-flex items-center gap-2 h-11 px-5 rounded-[5px] bg-gold text-midnight text-xs font-semibold hover:bg-gold-light"
                        >
                          Explore Offer <ArrowRight className="w-4 h-4" />
                        </Link>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {coupons.length > 0 && (
              <div>
                <div className="flex items-center justify-between gap-4 mb-5">
                  <h2 className="font-serif text-2xl sm:text-3xl text-ivory">Active Promotional Codes</h2>
                  <Link to="/offers" className="text-sm text-gold-light hover:underline">
                    All Offers →
                  </Link>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {coupons.slice(0, 3).map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl bg-midnight border border-gold/40 p-5 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-gold-light tracking-widest text-base">{c.code}</p>
                        <p className="text-xs text-cream mt-1">
                          {c.discount_type === 'percentage'
                            ? `${c.discount_value}% off`
                            : `${formatCurrency(c.discount_value, symbol)} off`}
                          {Number(c.min_order_amount) > 0 ? ` • Min order ${formatCurrency(c.min_order_amount, symbol)}` : ''}
                        </p>
                        {c.description && <p className="text-xs text-taupe mt-1 truncate">{c.description}</p>}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyCoupon(c.code)}
                        aria-label={`Copy coupon code ${c.code}`}
                        className="h-10 px-3 rounded border border-gold-border bg-raised text-xs text-ivory hover:border-gold hover:text-gold-light inline-flex items-center gap-1.5 shrink-0"
                      >
                        {copiedCode === c.code ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedCode === c.code ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {collections.length > 0 && (
              <div>
                <div className="flex items-center justify-between gap-4 mb-5">
                  <h2 className="font-serif text-2xl sm:text-3xl text-ivory">Curated Collections</h2>
                  <Link to="/collections" className="text-sm text-gold-light hover:underline">
                    All Collections →
                  </Link>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {collections.slice(0, 3).map((col) => (
                    <Link
                      key={col.id}
                      to={`/collections/${col.slug}`}
                      className="rounded-xl bg-raised border border-gold-border hover:border-gold p-5 transition-colors"
                    >
                      <h3 className="font-serif text-2xl text-ivory">{col.name}</h3>
                      {col.description && <p className="text-sm text-cream mt-1.5 line-clamp-2">{col.description}</p>}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* BRAND BENEFITS */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-14 sm:py-16">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            {
              icon: Award,
              title: 'Artisanal Craft',
              desc: 'Every cake and dessert is prepared in-house under Bite & Bliss quality standards.',
            },
            {
              icon: CakeSlice,
              title: 'Patisserie Variety',
              desc: 'Cakes, pastries, cupcakes, brownies, and fine desserts curated for everyday treats and milestones.',
            },
            {
              icon: Gift,
              title: 'Bespoke Occasions',
              desc: 'Select products support custom weights, flavours, eggless preparation, messages, and photo cakes.',
            },
            {
              icon: Truck,
              title: 'Scheduled Fulfilment',
              desc: settings?.pickup_enabled
                ? 'Choose local scheduled delivery in serviceable zones or convenient patisserie pickup.'
                : 'Scheduled local delivery across our configured serviceable postal codes.',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-xl bg-charcoal border border-gold-border/70 p-6 space-y-3"
              >
                <div className="w-11 h-11 rounded-lg bg-gold/10 border border-gold/30 flex items-center justify-center text-gold">
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </div>
                <h3 className="font-serif text-xl font-semibold text-ivory">{item.title}</h3>
                <p className="text-sm text-cream/90 leading-relaxed">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* GENUINE CUSTOMER REVIEWS (ONLY FROM DATABASE) */}
      {reviews.length > 0 && (
        <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pb-8">
          <div className="mb-8">
            <p className="text-[11px] uppercase tracking-[0.2em] text-gold font-semibold">Guest Impressions</p>
            <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-ivory mt-1">Customer Reviews</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {reviews.slice(0, 6).map((rev) => (
              <blockquote
                key={rev.id}
                className="rounded-xl bg-charcoal border border-gold-border/80 p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1 text-gold" aria-label={`Rated ${rev.rating} out of 5`}>
                      {[...Array(5)].map((_, idx) => (
                        <Star
                          key={idx}
                          className={`w-4 h-4 ${idx < rev.rating ? 'fill-current' : 'text-gold-border'}`}
                        />
                      ))}
                    </div>
                    <Quote className="w-4 h-4 text-gold-antique" aria-hidden="true" />
                  </div>
                  {rev.title && <p className="font-serif text-xl text-ivory">{rev.title}</p>}
                  <p className="text-sm text-cream leading-relaxed">{rev.comment}</p>
                </div>
                <footer className="pt-3 border-t border-gold-border/50 text-xs flex items-center justify-between gap-2">
                  <div>
                    <p className="font-medium text-ivory">{rev.reviewer_name || 'Customer'}</p>
                    {rev.product?.name && (
                      <Link to={`/product/${rev.product.slug}`} className="text-gold hover:underline">
                        {rev.product.name}
                      </Link>
                    )}
                  </div>
                  {rev.is_verified_purchase && (
                    <span className="text-[11px] text-success font-medium">Verified Purchase</span>
                  )}
                </footer>
              </blockquote>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
