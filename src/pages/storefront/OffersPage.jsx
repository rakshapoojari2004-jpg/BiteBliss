import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, TicketPercent } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { useToast } from '../../context/ToastContext';
import { fetchPublicOffers, fetchPublicProducts } from '../../services/storefrontService';
import { EmptyState, ErrorBanner, LoadingState } from '../../components/common/UI';
import { ProductCard } from '../../components/storefront/ProductCard';
import { formatCurrency, formatDate, getErrorMessage } from '../../utils/formatters';
import { computeVariantAndProductPricing } from '../../utils/pricing';

export function OffersPage() {
  const { settings } = useStore();
  const toast = useToast();
  const [coupons, setCoupons] = useState([]);
  const [banners, setBanners] = useState([]);
  const [discountedProducts, setDiscountedProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');

  const symbol = settings?.currency_symbol || '₹';

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [offersRes, prodsRes] = await Promise.allSettled([fetchPublicOffers(), fetchPublicProducts()]);
      if (offersRes.status === 'fulfilled') {
        setCoupons(offersRes.value.coupons || []);
        setBanners(offersRes.value.banners || []);
      } else {
        setCoupons([]);
        setBanners([]);
      }
      if (prodsRes.status === 'fulfilled') {
        setDiscountedProducts(prodsRes.value.filter((p) => computeVariantAndProductPricing(p).hasDiscount));
      } else {
        setDiscountedProducts([]);
      }
      if (offersRes.status === 'rejected' && prodsRes.status === 'rejected') {
        setError(getErrorMessage(offersRes.reason, 'Unable to load offers.'));
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load offers.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = `Offers & Promotions — ${settings?.store_name || 'Bite & Bliss'}`;
    load();
  }, [load, settings?.store_name]);

  const copyCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(code);
      toast.success(`Copied ${code}`);
      setTimeout(() => setCopied(''), 2500);
    } catch {
      toast.info(`Apply code ${code} during checkout.`);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-14 space-y-12">
      <div className="max-w-2xl space-y-2">
        <p className="text-[11px] uppercase tracking-[0.2em] text-gold font-semibold">Seasonal Specials</p>
        <h1 className="font-serif text-4xl sm:text-5xl font-semibold text-ivory">Offers &amp; Promotions</h1>
        <p className="text-sm sm:text-base text-cream">
          Active patisserie promotions and verified coupon codes available for your order.
        </p>
      </div>

      <ErrorBanner message={error} onRetry={load} />

      {loading ? (
        <LoadingState message="Loading active offers..." />
      ) : (
        <>
          {/* Active Coupons */}
          <section className="space-y-5">
            <h2 className="font-serif text-2xl sm:text-3xl text-ivory">Available Coupon Codes</h2>
            {coupons.length === 0 ? (
              <EmptyState
                title="No active coupon codes right now"
                description="Promotional coupon codes configured by Bite & Bliss will appear here automatically."
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {coupons.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl bg-charcoal border border-gold/50 p-6 flex flex-col justify-between gap-4 shadow-panel"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 px-3 py-1 rounded bg-gold/15 border border-gold/40 text-gold-light font-semibold tracking-widest text-sm">
                          <TicketPercent className="w-4 h-4" aria-hidden="true" /> {c.code}
                        </span>
                        <button
                          type="button"
                          onClick={() => copyCode(c.code)}
                          className="h-9 px-3 rounded border border-gold-border bg-raised text-xs text-ivory hover:border-gold inline-flex items-center gap-1.5"
                        >
                          {copied === c.code ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
                          {copied === c.code ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                      <p className="text-lg font-serif text-ivory pt-1">
                        {c.discount_type === 'percentage'
                          ? `${c.discount_value}% Off`
                          : `${formatCurrency(c.discount_value, symbol)} Off`}
                        {c.max_discount_amount ? ` (up to ${formatCurrency(c.max_discount_amount, symbol)})` : ''}
                      </p>
                      {c.description && <p className="text-xs text-cream leading-relaxed">{c.description}</p>}
                    </div>
                    <div className="pt-3 border-t border-gold-border/50 text-xs text-taupe flex justify-between gap-2">
                      <span>
                        {Number(c.min_order_amount) > 0
                          ? `Min order: ${formatCurrency(c.min_order_amount, symbol)}`
                          : 'No minimum order'}
                      </span>
                      <span>Valid till {formatDate(c.valid_until)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Active Campaign Banners */}
          {banners.length > 0 && (
            <section className="space-y-5">
              <h2 className="font-serif text-2xl sm:text-3xl text-ivory">Featured Campaigns</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {banners.map((b) => (
                  <div key={b.id} className="rounded-xl bg-charcoal border border-gold-border overflow-hidden">
                    {b.image_url && (
                      <img src={b.image_url} alt={b.alt_text || b.title} loading="lazy" className="w-full h-48 object-cover" />
                    )}
                    <div className="p-6 space-y-2">
                      <h3 className="font-serif text-2xl text-ivory">{b.title}</h3>
                      {b.short_description && <p className="text-sm text-cream">{b.short_description}</p>}
                      {b.link_destination && (
                        <Link to={b.link_destination} className="inline-block pt-2 text-xs font-semibold text-gold-light hover:underline">
                          Shop Promotion →
                        </Link>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Discounted Products */}
          {discountedProducts.length > 0 && (
            <section className="space-y-5">
              <h2 className="font-serif text-2xl sm:text-3xl text-ivory">Desserts on Special Pricing</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {discountedProducts.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
