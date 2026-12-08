import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Minus, Plus, ShoppingBag, Trash2, X, ArrowRight } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { useStore } from '../../context/StoreContext';
import { Button } from '../common/UI';
import { formatCurrency } from '../../utils/formatters';

export function CartDrawer() {
  const { items, itemCount, subtotalEstimate, drawerOpen, setDrawerOpen, updateQuantity, removeItem } = useCart();
  const { settings } = useStore();
  const navigate = useNavigate();
  const symbol = settings?.currency_symbol || '₹';

  useEffect(() => {
    if (!drawerOpen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [drawerOpen, setDrawerOpen]);

  if (!drawerOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Shopping Bag">
      <div className="fixed inset-0 bg-black/75" onClick={() => setDrawerOpen(false)} aria-hidden="true" />
      <aside className="relative z-10 w-full max-w-md bg-raised border-l border-gold-border h-full flex flex-col shadow-panel">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gold-border/70">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-gold" aria-hidden="true" />
            <h2 className="font-serif text-2xl font-semibold text-ivory">
              Your Bag <span className="text-sm font-sans text-taupe tabular-nums">({itemCount})</span>
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close shopping bag"
            className="p-2 rounded text-taupe hover:text-ivory hover:bg-surface"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-4">
              <ShoppingBag className="w-12 h-12 text-gold-antique/70" aria-hidden="true" />
              <div>
                <p className="font-serif text-2xl text-ivory">Your bag is empty</p>
                <p className="text-sm text-cream mt-1">Discover handcrafted cakes, pastries, and signature desserts.</p>
              </div>
              <Button
                onClick={() => {
                  setDrawerOpen(false);
                  navigate('/shop');
                }}
              >
                Explore Menu
              </Button>
            </div>
          ) : (
            items.map((item) => (
              <div key={item.id} className="flex gap-3.5 rounded-lg bg-charcoal border border-gold-border/70 p-3">
                <Link
                  to={item.slug ? `/product/${item.slug}` : '/shop'}
                  onClick={() => setDrawerOpen(false)}
                  className="w-20 h-24 rounded bg-midnight border border-gold-border/60 overflow-hidden shrink-0"
                >
                  {item.image_url ? (
                    <img src={item.image_url} alt={item.name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-taupe">B&amp;B</div>
                  )}
                </Link>

                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        to={item.slug ? `/product/${item.slug}` : '/shop'}
                        onClick={() => setDrawerOpen(false)}
                        className="text-sm font-medium text-ivory hover:text-gold-light truncate"
                      >
                        {item.name}
                      </Link>
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        aria-label={`Remove ${item.name}`}
                        className="p-1 text-taupe hover:text-danger shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    {item.variant_name && <p className="text-xs text-cream mt-0.5">{item.variant_name}</p>}
                    {Array.isArray(item.customizations) && item.customizations.length > 0 && (
                      <p className="text-[11px] text-gold-light mt-0.5 line-clamp-2">
                        {item.customizations.map((c) => `${c.option_label || c.option_key}: ${c.value}`).join(' • ')}
                      </p>
                    )}
                    {!item.availability?.available && (
                      <p className="text-xs text-danger mt-1">{item.availability?.label || 'Unavailable'}</p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 mt-2">
                    <div className="inline-flex items-center rounded border border-gold-border bg-midnight">
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.id, item.quantity - 1)}
                        aria-label={`Decrease quantity of ${item.name}`}
                        className="w-8 h-8 flex items-center justify-center text-cream hover:text-gold-light"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-2.5 text-xs font-medium text-ivory tabular-nums">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.id, item.quantity + 1)}
                        disabled={item.quantity >= (item.availability?.maxQuantity || 50)}
                        aria-label={`Increase quantity of ${item.name}`}
                        className="w-8 h-8 flex items-center justify-center text-cream hover:text-gold-light disabled:opacity-40"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <span className="text-sm font-semibold text-gold-light tabular-nums">
                      {formatCurrency(item.line_subtotal, symbol)}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {items.length > 0 && (
          <div className="p-5 border-t border-gold-border/70 bg-charcoal space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-cream">Estimated Subtotal</span>
              <span className="text-lg font-semibold text-gold-light tabular-nums">
                {formatCurrency(subtotalEstimate, symbol)}
              </span>
            </div>
            <p className="text-[11px] text-taupe">
              Delivery fees, applicable taxes, and coupons are verified and calculated at checkout.
            </p>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <Button
                variant="secondary"
                onClick={() => {
                  setDrawerOpen(false);
                  navigate('/cart');
                }}
              >
                View Bag
              </Button>
              <Button
                onClick={() => {
                  setDrawerOpen(false);
                  navigate('/checkout');
                }}
              >
                Checkout <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
