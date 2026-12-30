import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { useStore } from '../../context/StoreContext';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../hooks/useConfirm';
import { previewCheckoutTotals } from '../../services/checkoutService';
import { Button, ConfirmDialog, EmptyState, LoadingState } from '../../components/common/UI';
import { RequiredCustomizationResolver } from '../../components/storefront/RequiredCustomizationResolver';
import { formatCurrency } from '../../utils/formatters';

export function CartPage() {
  const {
    items,
    itemCount,
    subtotalEstimate,
    hasUnavailableItems,
    loading,
    updateQuantity,
    changeVariant,
    updateCustomizations,
    removeItem,
    clearCart,
  } = useCart();
  const { settings } = useStore();
  const toast = useToast();
  const navigate = useNavigate();
  const { dialog, confirm } = useConfirm();
  const symbol = settings?.currency_symbol || '₹';

  const [serverPreview, setServerPreview] = useState(null);
  const [validating, setValidating] = useState(false);

  const revalidate = useCallback(async () => {
    if (items.length === 0) {
      setServerPreview(null);
      return;
    }
    setValidating(true);
    try {
      const preview = await previewCheckoutTotals({
        items,
        fulfilmentType: settings?.pickup_enabled ? 'pickup' : 'delivery',
        postalCode: null,
        couponCode: null,
        businessSettings: settings,
      });
      setServerPreview(preview);
    } catch {
      // Fallback gracefully if RPC isn't available yet
      setServerPreview(null);
    } finally {
      setValidating(false);
    }
  }, [items, settings?.pickup_enabled]);

  useEffect(() => {
    document.title = `Shopping Bag — ${settings?.store_name || 'Bite & Bliss'}`;
    revalidate();
  }, [revalidate, settings?.store_name]);

  const handleClear = async () => {
    const ok = await confirm({
      title: 'Clear Shopping Bag',
      message: 'Remove all items from your shopping bag?',
      confirmLabel: 'Clear Bag',
      danger: true,
    });
    if (!ok) return;
    await clearCart();
    toast.info('Shopping bag cleared.');
  };

  if (loading) {
    return (
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-16">
        <LoadingState message="Loading your shopping bag..." />
      </div>
    );
  }

  const displaySubtotal = serverPreview ? Number(serverPreview.subtotal_amount || 0) : subtotalEstimate;
  const displayTax = serverPreview?.tax_applicable ? Number(serverPreview.tax_amount || 0) : 0;
  const displayTotal = serverPreview ? Number(serverPreview.total_amount || 0) : subtotalEstimate;
  const previewErrors = serverPreview?.errors || [];

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-14 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-4xl sm:text-5xl font-semibold text-ivory">
            Shopping Bag <span className="text-xl text-taupe font-sans tabular-nums">({itemCount})</span>
          </h1>
          <p className="text-sm text-cream mt-1">Review your selections, variants, and custom notes before checkout.</p>
        </div>
        {items.length > 0 && (
          <Button variant="ghost" size="sm" className="text-danger" onClick={handleClear}>
            <Trash2 className="w-4 h-4" /> Clear Bag
          </Button>
        )}
      </div>

      {items.length === 0 ? (
        <EmptyState
          title="Your shopping bag is empty"
          description="Explore Bite & Bliss cakes, pastries, cupcakes, brownies, and desserts to begin your order."
          action={
            <Button onClick={() => navigate('/shop')}>
              <ShoppingBag className="w-4 h-4" /> Browse Patisserie Menu
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Items List */}
          <div className="lg:col-span-8 space-y-4">
            {previewErrors.length > 0 && (
              <div role="alert" className="rounded-xl bg-danger/10 border border-danger/40 p-4 space-y-1 text-xs text-ivory">
                <p className="font-semibold text-danger flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" /> Bag Validation Notice
                </p>
                {previewErrors.map((err, idx) => (
                  <p key={idx} className="text-cream">• {err}</p>
                ))}
              </div>
            )}

            {items.map((item) => {
              const variants = (item.product?.product_variants || []).filter((v) => v.is_active !== false);
              return (
                <div
                  key={item.id}
                  className="rounded-xl bg-charcoal border border-gold-border/80 p-4 sm:p-5 flex flex-col sm:flex-row gap-4 sm:items-center"
                >
                  <Link
                    to={item.slug ? `/product/${item.slug}` : '/shop'}
                    className="w-24 h-28 rounded-lg bg-midnight border border-gold-border/60 overflow-hidden shrink-0"
                  >
                    {item.image_url ? (
                      <img src={item.image_url} alt={item.name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs text-taupe">B&amp;B</div>
                    )}
                  </Link>

                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <Link
                          to={item.slug ? `/product/${item.slug}` : '/shop'}
                          className="font-serif text-2xl text-ivory hover:text-gold-light"
                        >
                          {item.name}
                        </Link>
                        <p className="text-xs text-taupe tabular-nums">
                          Unit Price: {formatCurrency(item.unit_price, symbol)}
                          {item.display_mrp && (
                            <span className="ml-2 line-through">{formatCurrency(item.display_mrp, symbol)}</span>
                          )}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        aria-label={`Remove ${item.name} from bag`}
                        className="p-2 rounded text-taupe hover:text-danger hover:bg-raised"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {variants.length > 0 && (
                      <div className="flex items-center gap-2">
                        <label htmlFor={`var-${item.id}`} className="text-xs text-taupe">
                          Option:
                        </label>
                        <select
                          id={`var-${item.id}`}
                          value={item.variant_id || ''}
                          onChange={(e) => {
                            const nextVar = variants.find((v) => v.id === e.target.value) || null;
                            changeVariant(item.id, nextVar);
                          }}
                          className="h-9 rounded bg-midnight border border-gold-border px-2.5 text-xs text-ivory"
                        >
                          {variants.map((v) => (
                            <option key={v.id} value={v.id} disabled={v.is_available === false}>
                              {v.variant_name} {v.is_available === false ? '(Unavailable)' : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {Array.isArray(item.customizations) && item.customizations.length > 0 && (
                      <div className="rounded bg-midnight/80 border border-gold-border/50 px-3 py-2 text-xs text-cream space-y-0.5">
                        {item.customizations.map((c, idx) => (
                          <p key={idx}>
                            <span className="text-taupe">{c.option_label || c.option_key}:</span>{' '}
                            <span className="text-gold-light">{c.value}</span>
                          </p>
                        ))}
                      </div>
                    )}

                    <RequiredCustomizationResolver
                      item={item}
                      onUpdateCustomizations={updateCustomizations}
                      symbol={symbol}
                    />

                    {!item.availability?.available && (
                      <p className="text-xs text-danger font-medium">{item.availability?.label || 'Currently unavailable'}</p>
                    )}

                    <div className="flex items-center justify-between pt-2">
                      <div className="inline-flex items-center rounded border border-gold-border bg-midnight">
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.id, item.quantity - 1)}
                          aria-label={`Decrease quantity of ${item.name}`}
                          className="w-9 h-9 flex items-center justify-center text-cream hover:text-gold-light"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-3 text-sm font-medium text-ivory tabular-nums">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.id, item.quantity + 1)}
                          disabled={item.quantity >= (item.availability?.maxQuantity || 50)}
                          aria-label={`Increase quantity of ${item.name}`}
                          className="w-9 h-9 flex items-center justify-center text-cream hover:text-gold-light disabled:opacity-40"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <p className="text-lg font-semibold text-gold-light tabular-nums">
                        {formatCurrency(item.line_subtotal, symbol)}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Order Summary */}
          <aside className="lg:col-span-4 rounded-xl bg-charcoal border border-gold-border p-6 space-y-5 sticky top-24 shadow-panel">
            <h2 className="font-serif text-2xl font-semibold text-ivory border-b border-gold-border/60 pb-3">
              Order Summary
            </h2>

            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between text-cream">
                <span>Subtotal ({itemCount} item{itemCount === 1 ? '' : 's'})</span>
                <span className="tabular-nums text-ivory">{formatCurrency(displaySubtotal, symbol)}</span>
              </div>
              {serverPreview?.tax_applicable && (
                <div className="flex justify-between text-cream">
                  <span>Estimated GST</span>
                  <span className="tabular-nums text-ivory">{formatCurrency(displayTax, symbol)}</span>
                </div>
              )}
              <div className="flex justify-between text-taupe text-xs">
                <span>Delivery &amp; Coupons</span>
                <span>Calculated at checkout</span>
              </div>
              <div className="flex justify-between text-lg font-semibold text-gold-light pt-3 border-t border-gold-border/60">
                <span>Estimated Total</span>
                <span className="tabular-nums">{formatCurrency(displayTotal, symbol)}</span>
              </div>
            </div>

            <Button
              size="lg"
              className="w-full"
              disabled={hasUnavailableItems || validating || previewErrors.length > 0}
              onClick={() => navigate('/checkout')}
            >
              Proceed to Checkout <ArrowRight className="w-4 h-4" />
            </Button>

            <Link to="/shop" className="block text-center text-xs text-gold-light hover:underline">
              ← Continue Shopping
            </Link>
          </aside>
        </div>
      )}

      <ConfirmDialog dialog={dialog} />
    </div>
  );
}
