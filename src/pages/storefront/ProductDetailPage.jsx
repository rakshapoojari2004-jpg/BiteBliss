import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  CakeSlice,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Expand,
  Heart,
  Minus,
  Plus,
  ShoppingBag,
  Star,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useStore } from '../../context/StoreContext';
import { useToast } from '../../context/ToastContext';
import { useWishlist } from '../../context/WishlistContext';
import { uploadCustomCakeImage } from '../../services/checkoutService';
import {
  fetchProductReviews,
  fetchPublicProductBySlug,
  fetchPublicProducts,
  submitProductReview,
} from '../../services/storefrontService';
import { Button, EmptyState, ErrorBanner, LoadingState, StatusBadge } from '../../components/common/UI';
import { ProductCard } from '../../components/storefront/ProductCard';
import { formatCurrency, formatDate, getErrorMessage } from '../../utils/formatters';
import {
  calculateGstDisplayBreakdown,
  computeVariantAndProductPricing,
  getProductAvailability,
} from '../../utils/pricing';

export function ProductDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, profile, customerProfile } = useAuth();
  const { addItem } = useCart();
  const { isWishlisted, toggleWishlist } = useWishlist();
  const { settings } = useStore();
  const toast = useToast();

  const [product, setProduct] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Gallery state
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  // Selection state
  const [selectedVariantId, setSelectedVariantId] = useState(null);
  const [customValues, setCustomValues] = useState({});
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);
  const [uploadingPhotoKey, setUploadingPhotoKey] = useState('');
  const [customError, setCustomError] = useState('');

  // Review form state
  const [revRating, setRevRating] = useState(5);
  const [revTitle, setRevTitle] = useState('');
  const [revComment, setRevComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState('');

  const symbol = settings?.currency_symbol || '₹';

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const prod = await fetchPublicProductBySlug(slug);
      setProduct(prod);
      setActiveImageIdx(0);
      setCustomValues({});
      setQuantity(1);
      setCustomError('');

      if (prod) {
        const activeVars = prod.product_variants || [];
        const firstAvail = activeVars.find((v) => v.is_available !== false) || activeVars[0] || null;
        setSelectedVariantId(firstAvail?.id || null);

        const [revs, allProds] = await Promise.all([
          fetchProductReviews(prod.id).catch(() => []),
          fetchPublicProducts().catch(() => []),
        ]);
        setReviews(revs);
        setRelated(
          allProds
            .filter((p) => p.id !== prod.id && p.category_id === prod.category_id)
            .slice(0, 4)
        );
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load product details.'));
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (product) {
      document.title = `${product.name} — ${settings?.store_name || 'Bite & Bliss'}`;
    }
  }, [product, settings?.store_name]);

  const images = useMemo(() => product?.product_images || [], [product]);
  const variants = useMemo(() => product?.product_variants || [], [product]);
  const selectedVariant = useMemo(
    () => variants.find((v) => v.id === selectedVariantId) || null,
    [variants, selectedVariantId]
  );

  // Merge configured customization options with implicit supports_eggless / supports_photo_cake if needed
  const customOptions = useMemo(() => {
    const opts = [...(product?.product_customization_options || [])];
    if (product?.supports_eggless && !opts.some((o) => o.option_key.includes('eggless')) && variants.length === 0) {
      opts.push({
        id: 'implicit-eggless',
        option_key: 'eggless_preference',
        option_label: 'Eggless Preparation',
        field_type: 'boolean',
        is_required: false,
        extra_price: 0,
        choices_json: [],
      });
    }
    if (product?.supports_photo_cake && !opts.some((o) => o.field_type === 'image_upload')) {
      opts.push({
        id: 'implicit-photo',
        option_key: 'photo_cake_image',
        option_label: 'Photo Cake Image',
        field_type: 'image_upload',
        is_required: false,
        extra_price: 0,
        choices_json: [],
      });
    }
    return opts;
  }, [product, variants.length]);

  const customizationExtra = useMemo(() => {
    return customOptions.reduce((sum, opt) => {
      const val = customValues[opt.option_key];
      if (!val) return sum;
      if (opt.field_type === 'boolean' && val.value !== 'true') return sum;
      if (String(val.value || '').trim() === '') return sum;
      return sum + Number(opt.extra_price || 0);
    }, 0);
  }, [customOptions, customValues]);

  const pricing = useMemo(
    () => computeVariantAndProductPricing(product, selectedVariant, customizationExtra),
    [product, selectedVariant, customizationExtra]
  );

  const availability = useMemo(
    () => getProductAvailability(product, selectedVariant),
    [product, selectedVariant]
  );

  const taxPreview = useMemo(
    () =>
      calculateGstDisplayBreakdown(
        pricing.effectiveUnitPrice * quantity,
        product?.tax_configuration,
        Boolean(settings?.is_gst_registered)
      ),
    [pricing.effectiveUnitPrice, quantity, product?.tax_configuration, settings?.is_gst_registered]
  );

  const ratingSummary = useMemo(() => {
    if (reviews.length === 0) return { count: 0, average: 0 };
    const sum = reviews.reduce((acc, r) => acc + Number(r.rating || 0), 0);
    return { count: reviews.length, average: Math.round((sum / reviews.length) * 10) / 10 };
  }, [reviews]);

  const handlePhotoUpload = async (opt, file) => {
    if (!file) return;
    if (!isAuthenticated || !profile?.id) {
      toast.error('Please sign in to upload a photo for custom photo cakes.');
      return;
    }
    setUploadingPhotoKey(opt.option_key);
    try {
      const uploaded = await uploadCustomCakeImage(profile.id, file);
      setCustomValues((prev) => ({
        ...prev,
        [opt.option_key]: {
          option_key: opt.option_key,
          option_label: opt.option_label,
          value: file.name,
          storage_path: uploaded.storage_path,
          preview_url: uploaded.preview_url,
        },
      }));
      toast.success('Photo uploaded for your custom cake.');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Unable to upload photo.'));
    } finally {
      setUploadingPhotoKey('');
    }
  };

  const handleAddToCart = async () => {
    if (!availability.available) return;
    if (!isAuthenticated) {
      toast.info('Please sign in to add items to your bag.');
      navigate('/login', { state: { from: location } });
      return;
    }
    setCustomError('');

    // Validate required customizations
    for (const opt of customOptions) {
      const entry = customValues[opt.option_key];
      const hasVal =
        opt.field_type === 'boolean'
          ? entry?.value === 'true'
          : Boolean(entry?.value && String(entry.value).trim() !== '');
      if (opt.is_required && !hasVal) {
        setCustomError(`Please complete required option: ${opt.option_label}.`);
        return;
      }
      if (opt.max_length && entry?.value && String(entry.value).length > opt.max_length) {
        setCustomError(`${opt.option_label} cannot exceed ${opt.max_length} characters.`);
        return;
      }
    }

    const customizations = Object.values(customValues).filter((c) => {
      if (!c) return false;
      if (c.value === 'false' || String(c.value ?? '').trim() === '') return false;
      return true;
    });

    setAdding(true);
    try {
      await addItem({
        product,
        variant: selectedVariant,
        customizations,
        quantity,
        openDrawer: true,
      });
      toast.success(`Added ${quantity} × "${product.name}" to your bag.`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not add item to bag.'));
    } finally {
      setAdding(false);
    }
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    setReviewError('');
    if (!revComment.trim() || revComment.trim().length < 3) {
      const msg = 'Please write at least 3 characters for your review.';
      setReviewError(msg);
      toast.error(msg);
      return;
    }
    setSubmittingReview(true);
    try {
      await submitProductReview({
        productId: product.id,
        rating: revRating,
        title: revTitle,
        comment: revComment,
        reviewerName: customerProfile?.full_name || profile?.full_name || profile?.email?.split('@')[0] || 'Patisserie Guest',
        productName: product.name,
        productSlug: product.slug,
      });
      toast.success('Thank you! Your review has been recorded.');
      setRevTitle('');
      setRevComment('');
      const freshReviews = await fetchProductReviews(product.id);
      setReviews(freshReviews);
    } catch (err) {
      const msg = getErrorMessage(err, 'Unable to submit review.');
      setReviewError(msg);
      toast.error(msg);
    } finally {
      setSubmittingReview(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-16">
        <LoadingState message="Loading patisserie details..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-16">
        <ErrorBanner message={error} onRetry={load} />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-16">
        <EmptyState
          title="Dessert not found"
          description="This creation may no longer be active or the link may be incorrect."
          action={
            <Link to="/shop" className="inline-flex items-center h-11 px-5 rounded-[5px] bg-gold text-midnight text-sm font-semibold">
              Back to Catalogue
            </Link>
          }
        />
      </div>
    );
  }

  const activeImg = images[activeImageIdx] || null;
  const wishlisted = isWishlisted(product.id);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-12 space-y-16">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="text-xs text-taupe flex flex-wrap items-center gap-2">
        <Link to="/" className="hover:text-gold-light">Home</Link>
        <span>/</span>
        <Link to="/shop" className="hover:text-gold-light">Shop</Link>
        {product.category && (
          <>
            <span>/</span>
            <Link to={`/category/${product.category.slug}`} className="hover:text-gold-light">
              {product.category.name}
            </Link>
          </>
        )}
        {product.subcategory && (
          <>
            <span>/</span>
            <Link to={`/category/${product.subcategory.slug}`} className="hover:text-gold-light">
              {product.subcategory.name}
            </Link>
          </>
        )}
        <span>/</span>
        <span className="text-gold-light">{product.name}</span>
      </nav>

      {/* Main Product Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left: Image Gallery */}
        <div className="lg:col-span-6 space-y-4">
          <div className="relative aspect-[4/5] rounded-2xl bg-charcoal border border-gold-border/80 overflow-hidden shadow-panel">
            {activeImg?.image_url ? (
              <img
                src={activeImg.image_url}
                alt={activeImg.alt_text || product.name}
                onClick={() => setZoomed((z) => !z)}
                className={`w-full h-full object-cover cursor-zoom-in transition-transform duration-300 ${
                  zoomed ? 'scale-125 cursor-zoom-out' : 'scale-100'
                }`}
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-taupe gap-3">
                <CakeSlice className="w-16 h-16 text-gold-antique/70" aria-hidden="true" />
                <span className="text-xs uppercase tracking-[0.2em]">Bite &amp; Bliss</span>
              </div>
            )}

            {activeImg?.image_url && (
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                aria-label="View full screen image"
                className="absolute bottom-4 right-4 h-10 px-3 rounded-lg bg-midnight/85 border border-gold-border text-xs text-ivory hover:border-gold inline-flex items-center gap-1.5 backdrop-blur-sm"
              >
                <Expand className="w-3.5 h-3.5 text-gold" /> Full Screen
              </button>
            )}
          </div>

          {images.length > 1 && (
            <div className="grid grid-cols-5 gap-3">
              {images.map((img, idx) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => {
                    setActiveImageIdx(idx);
                    setZoomed(false);
                  }}
                  aria-label={`View image ${idx + 1}`}
                  className={`aspect-square rounded-lg overflow-hidden border transition-colors ${
                    idx === activeImageIdx ? 'border-gold ring-1 ring-gold' : 'border-gold-border/70 hover:border-gold/60'
                  }`}
                >
                  <img src={img.image_url} alt={img.alt_text || `${product.name} ${idx + 1}`} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Purchase Info & Customization */}
        <div className="lg:col-span-6 space-y-6">
          <div className="space-y-3 border-b border-gold-border/60 pb-6">
            <div className="flex flex-wrap items-center gap-2">
              {product.is_bestseller && <StatusBadge tone="gold">Bestseller</StatusBadge>}
              {product.is_featured && <StatusBadge tone="gold">Signature</StatusBadge>}
              {product.supports_eggless && <StatusBadge tone="success">Eggless Option</StatusBadge>}
              <StatusBadge
                tone={
                  !availability.available ? 'danger' : availability.status === 'low_stock' ? 'warning' : 'success'
                }
              >
                {availability.label}
              </StatusBadge>
            </div>

            <h1 className="font-serif text-4xl sm:text-5xl font-semibold text-ivory leading-tight">
              {product.name}
            </h1>

            {ratingSummary.count > 0 && (
              <div className="flex items-center gap-2 text-sm text-gold-light">
                <div className="flex items-center gap-0.5">
                  {[...Array(5)].map((_, i) => (
                    <Star
                      key={i}
                      className={`w-4 h-4 ${i < Math.round(ratingSummary.average) ? 'fill-current' : 'text-gold-border'}`}
                    />
                  ))}
                </div>
                <span className="tabular-nums font-medium">{ratingSummary.average}</span>
                <a href="#reviews-section" className="text-xs text-cream hover:underline">
                  ({ratingSummary.count} review{ratingSummary.count === 1 ? '' : 's'})
                </a>
              </div>
            )}

            {product.short_description && (
              <p className="text-base text-cream leading-relaxed">{product.short_description}</p>
            )}

            {/* Pricing Block */}
            <div className="pt-2 space-y-1.5">
              <div className="flex flex-wrap items-baseline gap-3 tabular-nums">
                <span className="text-3xl font-semibold text-gold-light">
                  {formatCurrency(pricing.effectiveUnitPrice, symbol)}
                </span>
                {pricing.displayMrp && (
                  <span className="text-base text-taupe line-through">
                    MRP: {formatCurrency(pricing.displayMrp, symbol)}
                  </span>
                )}
                {pricing.hasDiscount && (
                  <span className="px-2.5 py-0.5 rounded bg-success/15 border border-success/40 text-success text-xs font-semibold">
                    You Save {formatCurrency(pricing.discountAmount, symbol)} ({pricing.discountPercent}% off)
                  </span>
                )}
              </div>

              {taxPreview.applicable ? (
                <p className="text-xs text-taupe">
                  Applicable GST ({taxPreview.components.map((c) => `${c.component_type} ${c.rate_percent}%`).join(' + ')}):{' '}
                  {formatCurrency(taxPreview.totalTax, symbol)} calculated at checkout.
                </p>
              ) : (
                <p className="text-xs text-taupe">Final total confirmed at checkout.</p>
              )}
            </div>
          </div>

          {/* Variants Selector */}
          {variants.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-gold-light">
                  Select Option / Weight
                </p>
                {selectedVariant?.sku && <span className="text-xs text-taupe">SKU: {selectedVariant.sku}</span>}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {variants.map((v) => {
                  const vAvail = getProductAvailability(product, v);
                  const vPrice = computeVariantAndProductPricing(product, v, 0);
                  const isSelected = selectedVariant?.id === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        setSelectedVariantId(v.id);
                        setQuantity(1);
                      }}
                      className={`text-left rounded-lg p-3.5 border transition-colors ${
                        isSelected
                          ? 'bg-gold/15 border-gold text-ivory'
                          : 'bg-charcoal border-gold-border/80 text-cream hover:border-gold/60'
                      } ${!vAvail.available ? 'opacity-60' : ''}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-ivory">{v.variant_name}</span>
                        <span className="text-sm font-semibold text-gold-light tabular-nums">
                          {formatCurrency(vPrice.effectiveUnitPrice, symbol)}
                        </span>
                      </div>
                      <p className="text-xs text-taupe mt-1">
                        {[v.weight_label, v.flavour, v.is_eggless ? 'Eggless' : null, !vAvail.available ? 'Unavailable' : null]
                          .filter(Boolean)
                          .join(' • ')}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Customizations */}
          {customOptions.length > 0 && (
            <div className="rounded-xl bg-charcoal border border-gold-border/80 p-5 space-y-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-gold-light">
                Personalization &amp; Custom Options
              </p>

              {customOptions.map((opt) => {
                const current = customValues[opt.option_key] || {
                  option_key: opt.option_key,
                  option_label: opt.option_label,
                  value: '',
                };

                return (
                  <div key={opt.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor={`cust-${opt.option_key}`} className="font-medium text-ivory">
                        {opt.option_label}
                        {opt.is_required && <span className="text-gold ml-1">*</span>}
                      </label>
                      {Number(opt.extra_price) > 0 && (
                        <span className="text-gold-light tabular-nums">
                          +{formatCurrency(opt.extra_price, symbol)}
                        </span>
                      )}
                    </div>

                    {opt.field_type === 'select' && (
                      <select
                        id={`cust-${opt.option_key}`}
                        value={current.value}
                        onChange={(e) =>
                          setCustomValues((prev) => ({
                            ...prev,
                            [opt.option_key]: {
                              option_key: opt.option_key,
                              option_label: opt.option_label,
                              value: e.target.value,
                            },
                          }))
                        }
                        className="w-full h-11 rounded-[5px] bg-midnight border border-gold-border px-3 text-sm text-ivory"
                      >
                        <option value="">Choose {opt.option_label}</option>
                        {(opt.choices_json || []).map((choice) => (
                          <option key={choice} value={choice}>
                            {choice}
                          </option>
                        ))}
                      </select>
                    )}

                    {opt.field_type === 'text' && (
                      <div>
                        <input
                          id={`cust-${opt.option_key}`}
                          type="text"
                          maxLength={opt.max_length || 80}
                          value={current.value}
                          onChange={(e) =>
                            setCustomValues((prev) => ({
                              ...prev,
                              [opt.option_key]: {
                                option_key: opt.option_key,
                                option_label: opt.option_label,
                                value: e.target.value,
                              },
                            }))
                          }
                          placeholder={`Enter ${opt.option_label.toLowerCase()}...`}
                          className="w-full h-11 rounded-[5px] bg-midnight border border-gold-border px-3.5 text-sm text-ivory placeholder:text-taupe"
                        />
                        {opt.max_length && (
                          <p className="text-[11px] text-taupe mt-1 text-right tabular-nums">
                            {String(current.value || '').length}/{opt.max_length}
                          </p>
                        )}
                      </div>
                    )}

                    {opt.field_type === 'boolean' && (
                      <label className="flex items-center gap-2.5 rounded-[5px] bg-midnight border border-gold-border px-3.5 py-2.5 text-sm text-cream cursor-pointer">
                        <input
                          id={`cust-${opt.option_key}`}
                          type="checkbox"
                          checked={current.value === 'true'}
                          onChange={(e) =>
                            setCustomValues((prev) => ({
                              ...prev,
                              [opt.option_key]: {
                                option_key: opt.option_key,
                                option_label: opt.option_label,
                                value: e.target.checked ? 'true' : 'false',
                              },
                            }))
                          }
                          className="h-4 w-4 accent-[#C9A45C]"
                        />
                        <span>Yes, include {opt.option_label}</span>
                      </label>
                    )}

                    {opt.field_type === 'image_upload' && (
                      <div className="space-y-2">
                        {!isAuthenticated ? (
                          <p className="text-xs text-cream bg-midnight border border-gold-border rounded p-3">
                            Please{' '}
                            <Link to="/login" className="text-gold-light underline">
                              sign in
                            </Link>{' '}
                            to upload a custom cake photo securely.
                          </p>
                        ) : (
                          <div className="flex flex-wrap items-center gap-3">
                            <label className="inline-flex items-center gap-2 h-10 px-4 rounded-[5px] bg-midnight border border-gold-border hover:border-gold text-xs text-ivory cursor-pointer">
                              <Upload className="w-4 h-4 text-gold" />
                              {uploadingPhotoKey === opt.option_key ? 'Uploading...' : current.value ? 'Replace Photo' : 'Upload Photo'}
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                className="hidden"
                                disabled={uploadingPhotoKey === opt.option_key}
                                onChange={(e) => handlePhotoUpload(opt, e.target.files?.[0])}
                              />
                            </label>
                            {current.preview_url && (
                              <img src={current.preview_url} alt="Uploaded custom cake" className="w-12 h-12 rounded object-cover border border-gold" />
                            )}
                            {current.value && <span className="text-xs text-success">{current.value}</span>}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {customError && (
            <div role="alert" className="flex items-center gap-2 rounded-lg bg-danger/10 border border-danger/40 px-4 py-3 text-xs text-ivory">
              <AlertCircle className="w-4 h-4 text-danger shrink-0" />
              <span>{customError}</span>
            </div>
          )}

          {/* Quantity & Primary Actions */}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <div className="inline-flex items-center rounded-[5px] border border-gold-border bg-charcoal h-12">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                className="w-11 h-full flex items-center justify-center text-cream hover:text-gold-light"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="px-4 text-sm font-semibold text-ivory tabular-nums">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(availability.maxQuantity || 20, q + 1))}
                disabled={!availability.available || quantity >= (availability.maxQuantity || 20)}
                aria-label="Increase quantity"
                className="w-11 h-full flex items-center justify-center text-cream hover:text-gold-light disabled:opacity-40"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <Button
              size="lg"
              className="flex-1 min-w-[180px]"
              disabled={!availability.available}
              loading={adding}
              onClick={handleAddToCart}
            >
              <ShoppingBag className="w-4 h-4" />
              {availability.available ? `Add to Bag — ${formatCurrency(pricing.effectiveUnitPrice * quantity, symbol)}` : availability.label}
            </Button>

            <button
              type="button"
              onClick={async () => {
                if (!isAuthenticated) {
                  toast.info('Please sign in to like or save products.');
                  navigate('/login', { state: { from: location } });
                  return;
                }
                try {
                  const added = await toggleWishlist(product.id);
                  toast.success(added ? 'Saved to wishlist.' : 'Removed from wishlist.');
                } catch (err) {
                  toast.error(getErrorMessage(err));
                }
              }}
              aria-pressed={wishlisted}
              aria-label={wishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
              className={`w-12 h-12 rounded-[5px] border flex items-center justify-center transition-colors ${
                wishlisted
                  ? 'bg-gold text-midnight border-gold'
                  : 'bg-charcoal border-gold-border text-ivory hover:border-gold hover:text-gold-light'
              }`}
            >
              <Heart className={`w-5 h-5 ${wishlisted ? 'fill-current' : ''}`} />
            </button>
          </div>

          {/* Product Details, Ingredients, Allergens & Storage */}
          <div className="space-y-4 pt-4 border-t border-gold-border/60 text-sm">
            {product.prep_time_hours !== null && product.prep_time_hours !== undefined && (
              <p className="flex items-center gap-2 text-cream">
                <Clock className="w-4 h-4 text-gold shrink-0" />
                <span>Preparation lead time: {product.prep_time_hours} hour{product.prep_time_hours === 1 ? '' : 's'}</span>
              </p>
            )}

            {product.description && (
              <div className="space-y-1">
                <h2 className="font-serif text-xl text-gold-light">Description</h2>
                <p className="text-cream leading-relaxed whitespace-pre-line">{product.description}</p>
              </div>
            )}

            {product.ingredients && (
              <div className="space-y-1">
                <h2 className="font-serif text-xl text-gold-light">Ingredients</h2>
                <p className="text-cream leading-relaxed">{product.ingredients}</p>
              </div>
            )}

            {product.allergens && (
              <div className="rounded-lg bg-warning/10 border border-warning/40 p-3.5 space-y-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-warning">Allergen Information</p>
                <p className="text-xs text-ivory leading-relaxed">{product.allergens}</p>
              </div>
            )}

            {product.storage_instructions && (
              <div className="space-y-1">
                <h2 className="font-serif text-xl text-gold-light">Storage &amp; Serving</h2>
                <p className="text-cream leading-relaxed">{product.storage_instructions}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Reviews & Ratings */}
      <section id="reviews-section" className="pt-10 border-t border-gold-border/60 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 space-y-5">
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-gold font-semibold">Guest Feedback</p>
            <h2 className="font-serif text-3xl text-ivory mt-1">Ratings &amp; Reviews</h2>
            <p className="text-sm text-cream mt-1">
              {ratingSummary.count > 0
                ? `${ratingSummary.average} out of 5 based on ${ratingSummary.count} genuine review${ratingSummary.count === 1 ? '' : 's'}.`
                : 'No customer reviews submitted for this creation yet.'}
            </p>
          </div>

          <div className="rounded-xl bg-charcoal border border-gold-border/80 p-5 space-y-4">
            <h3 className="font-serif text-2xl text-ivory">Write a Review</h3>
            {!isAuthenticated ? (
              <p className="text-sm text-cream">
                Please{' '}
                <Link to="/login" className="text-gold-light underline">
                  sign in
                </Link>{' '}
                to submit a product review.
              </p>
            ) : (
              <form onSubmit={handleReviewSubmit} className="space-y-3">
                <div>
                  <span className="block text-xs uppercase tracking-wider text-cream mb-1.5">Your Rating</span>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setRevRating(n)}
                        aria-label={`Rate ${n} stars`}
                        className="p-1"
                      >
                        <Star className={`w-5 h-5 ${n <= revRating ? 'text-gold fill-current' : 'text-gold-border'}`} />
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label htmlFor="rev-title" className="block text-xs uppercase tracking-wider text-cream mb-1">
                    Title (Optional)
                  </label>
                  <input
                    id="rev-title"
                    value={revTitle}
                    onChange={(e) => setRevTitle(e.target.value)}
                    placeholder="Rich ganache and balanced sweetness"
                    className="w-full h-10 rounded-[5px] bg-midnight border border-gold-border px-3 text-sm text-ivory"
                  />
                </div>
                <div>
                  <label htmlFor="rev-comment" className="block text-xs uppercase tracking-wider text-cream mb-1">
                    Review *
                  </label>
                  <textarea
                    id="rev-comment"
                    rows={3}
                    value={revComment}
                    onChange={(e) => setRevComment(e.target.value)}
                    placeholder="Share your experience..."
                    className="w-full rounded-[5px] bg-midnight border border-gold-border px-3 py-2 text-sm text-ivory"
                  />
                </div>
                <ErrorBanner message={reviewError} />
                <Button type="submit" loading={submittingReview} className="w-full">
                  Submit Review
                </Button>
              </form>
            )}
          </div>
        </div>

        <div className="lg:col-span-7 space-y-4">
          {reviews.length === 0 ? (
            <EmptyState
              title="Be the first to review"
              description="Verified customer reviews appear here once guests share their feedback."
            />
          ) : (
            reviews.map((rev) => (
              <article key={rev.id} className="rounded-xl bg-charcoal border border-gold-border/70 p-5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-0.5 text-gold">
                      {[...Array(5)].map((_, i) => (
                        <Star key={i} className={`w-4 h-4 ${i < rev.rating ? 'fill-current' : 'text-gold-border'}`} />
                      ))}
                    </div>
                    {rev.is_verified_purchase && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-success font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Verified Purchase
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-taupe">{formatDate(rev.created_at)}</span>
                </div>
                {rev.title && <h4 className="font-serif text-xl text-ivory">{rev.title}</h4>}
                <p className="text-sm text-cream leading-relaxed">{rev.comment}</p>
                <p className="text-xs text-taupe">— {rev.reviewer_name || 'Customer'}</p>
              </article>
            ))
          )}
        </div>
      </section>

      {/* Related Products */}
      {related.length > 0 && (
        <section className="pt-10 border-t border-gold-border/60 space-y-6">
          <h2 className="font-serif text-3xl text-ivory">You May Also Enjoy</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* Fullscreen Lightbox */}
      {lightboxOpen && activeImg?.image_url && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Full screen image viewer"
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Close image viewer"
            className="absolute top-4 right-4 p-2.5 rounded-full bg-raised border border-gold-border text-ivory hover:text-gold-light"
          >
            <X className="w-5 h-5" />
          </button>
          {images.length > 1 && (
            <button
              type="button"
              onClick={() => setActiveImageIdx((i) => (i - 1 + images.length) % images.length)}
              aria-label="Previous image"
              className="absolute left-4 p-3 rounded-full bg-raised border border-gold-border text-ivory hover:text-gold-light"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}
          <img
            src={activeImg.image_url}
            alt={activeImg.alt_text || product.name}
            className="max-h-[88vh] max-w-[90vw] object-contain rounded-lg"
          />
          {images.length > 1 && (
            <button
              type="button"
              onClick={() => setActiveImageIdx((i) => (i + 1) % images.length)}
              aria-label="Next image"
              className="absolute right-4 p-3 rounded-full bg-raised border border-gold-border text-ivory hover:text-gold-light"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
