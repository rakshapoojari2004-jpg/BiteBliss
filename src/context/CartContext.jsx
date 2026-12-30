import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';
import {
  clearDbCart,
  fetchDbCartItems,
  removeDbCartItem,
  updateDbCartItemCustomizations,
  updateDbCartItemQuantity,
  updateDbCartItemVariant,
  upsertDbCartItem,
} from '../services/customerService';
import { computeVariantAndProductPricing, getPrimaryImage, getProductAvailability, roundMoney } from '../utils/pricing';

const USER_CART_PREFIX = 'bb_user_cart_v1_';
const CartContext = createContext(null);

function isMissingPhase2TableError(err) {
  const msg = String(err?.message || '');
  return err?.code === '42P01' || err?.code === 'PGRST205' || msg.includes('Could not find the table') || msg.includes('does not exist');
}

function getUserCartKey(userId) {
  return `${USER_CART_PREFIX}${userId || 'auth'}`;
}

export function buildCustomizationHash(customizations = []) {
  if (!Array.isArray(customizations) || customizations.length === 0) return '';
  const normalized = [...customizations]
    .filter((c) => c && c.option_key && String(c.value ?? '').trim() !== '')
    .sort((a, b) => String(a.option_key).localeCompare(String(b.option_key)))
    .map((c) => `${c.option_key}:${String(c.value).trim()}:${c.storage_path || ''}`);
  return normalized.join('|');
}

function readUserCart(userId) {
  if (!userId) return [];
  try {
    const raw = localStorage.getItem(getUserCartKey(userId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeUserCart(userId, items) {
  if (!userId) return;
  try {
    localStorage.setItem(getUserCartKey(userId), JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

function mapDbRowToCartItem(row) {
  const product = row.product;
  const variant = (product?.product_variants || []).find((v) => v.id === row.variant_id) || null;
  const customizations = Array.isArray(row.customization_json) ? row.customization_json : [];
  const customOptions = product?.product_customization_options || [];
  const customExtra = customizations.reduce((sum, c) => {
    const opt = customOptions.find((o) => o.option_key === c.option_key && o.is_active !== false);
    if (!opt) return sum;
    if (opt.field_type === 'boolean' && String(c.value) !== 'true') return sum;
    return sum + Number(opt.extra_price || 0);
  }, 0);

  const pricing = computeVariantAndProductPricing(product, variant, customExtra);
  const availability = getProductAvailability(product, variant);
  const primaryImage = getPrimaryImage(product);

  return {
    id: row.id,
    product_id: row.product_id,
    variant_id: row.variant_id || null,
    quantity: row.quantity,
    customizations,
    customization_hash: row.customization_hash || '',
    product,
    variant,
    name: product?.name || 'Product unavailable',
    slug: product?.slug || '',
    variant_name: variant?.variant_name || null,
    image_url: primaryImage?.image_url || null,
    unit_price: pricing.effectiveUnitPrice,
    display_mrp: pricing.displayMrp,
    line_subtotal: roundMoney(pricing.effectiveUnitPrice * row.quantity),
    availability,
  };
}

function hydrateGuestItem(item) {
  const pricing = computeVariantAndProductPricing(item.product, item.variant, item.customization_extra || 0);
  const availability = item.product ? getProductAvailability(item.product, item.variant) : { available: true, label: 'Available', maxQuantity: 50 };
  return {
    ...item,
    unit_price: pricing.effectiveUnitPrice,
    display_mrp: pricing.displayMrp,
    line_subtotal: roundMoney(pricing.effectiveUnitPrice * item.quantity),
    availability,
  };
}

export function CartProvider({ children }) {
  const { user, customerProfile, isAuthenticated } = useAuth();
  const activeUserKey = isAuthenticated ? user?.id || customerProfile?.id || 'auth' : null;
  const [items, setItems] = useState([]);
  const [cartId, setCartId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [drawerOpen, setDrawerOpenState] = useState(false);

  const setDrawerOpen = useCallback(
    (open) => {
      if (open && !isAuthenticated) {
        setDrawerOpenState(false);
        return;
      }
      setDrawerOpenState(Boolean(open));
    },
    [isAuthenticated]
  );

  const loadAuthenticatedCart = useCallback(async (custId, uKey) => {
    if (!custId) {
      setCartId(null);
      setItems(readUserCart(uKey).map(hydrateGuestItem));
      return;
    }
    setLoading(true);
    try {
      const localItems = readUserCart(uKey);
      const { cartId: dbCartId } = await fetchDbCartItems(custId);
      if (localItems.length > 0) {
        for (const g of localItems) {
          await upsertDbCartItem({
            cartId: dbCartId,
            productId: g.product_id,
            variantId: g.variant_id || null,
            customizations: g.customizations || [],
            customizationHash: g.customization_hash || buildCustomizationHash(g.customizations),
            quantity: g.quantity,
          });
        }
        writeUserCart(uKey, []);
      }
      const fresh = await fetchDbCartItems(custId);
      setCartId(fresh.cartId);
      setItems(fresh.items.map(mapDbRowToCartItem));
    } catch {
      // Fallback to authenticated user's local bag if DB cart tables haven't been migrated yet
      setItems(readUserCart(uKey).map(hydrateGuestItem));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated && customerProfile?.id) {
      loadAuthenticatedCart(customerProfile.id, activeUserKey);
    } else if (isAuthenticated) {
      setCartId(null);
      setItems(readUserCart(activeUserKey).map(hydrateGuestItem));
    } else {
      setCartId(null);
      setItems([]);
      setDrawerOpenState(false);
    }
  }, [isAuthenticated, customerProfile?.id, activeUserKey, loadAuthenticatedCart]);

  const refreshCart = useCallback(async () => {
    if (!isAuthenticated) {
      setItems([]);
      return;
    }
    if (customerProfile?.id) {
      await loadAuthenticatedCart(customerProfile.id, activeUserKey);
    } else {
      setItems(readUserCart(activeUserKey).map(hydrateGuestItem));
    }
  }, [isAuthenticated, customerProfile?.id, activeUserKey, loadAuthenticatedCart]);

  const requireAuthenticatedCart = useCallback(() => {
    if (!isAuthenticated) {
      const err = new Error('Please sign in to add items to your bag or place an order.');
      err.code = 'AUTH_REQUIRED';
      throw err;
    }
  }, [isAuthenticated]);

  const addItem = useCallback(
    async ({ product, variant = null, customizations = [], quantity = 1, openDrawer = true }) => {
      requireAuthenticatedCart();
      const hash = buildCustomizationHash(customizations);
      const customOptions = product?.product_customization_options || [];
      const customExtra = customizations.reduce((sum, c) => {
        const opt = customOptions.find((o) => o.option_key === c.option_key && o.is_active !== false);
        if (!opt) return sum;
        if (opt.field_type === 'boolean' && String(c.value) !== 'true') return sum;
        return sum + Number(opt.extra_price || 0);
      }, 0);

      if (customerProfile?.id) {
        try {
          let targetCartId = cartId;
          if (!targetCartId) {
            const fresh = await fetchDbCartItems(customerProfile.id);
            targetCartId = fresh.cartId;
            setCartId(targetCartId);
          }
          await upsertDbCartItem({
            cartId: targetCartId,
            productId: product.id,
            variantId: variant?.id || null,
            customizations,
            customizationHash: hash,
            quantity,
          });
          await loadAuthenticatedCart(customerProfile.id, activeUserKey);
          if (openDrawer) setDrawerOpen(true);
          return;
        } catch (err) {
          if (!isMissingPhase2TableError(err)) throw err;
        }
      }

      const current = readUserCart(activeUserKey);
      const idx = current.findIndex(
        (i) =>
          i.product_id === product.id &&
          (i.variant_id || null) === (variant?.id || null) &&
          (i.customization_hash || '') === hash
      );
      const primaryImage = getPrimaryImage(product);
      if (idx >= 0) {
        current[idx] = { ...current[idx], quantity: current[idx].quantity + quantity };
      } else {
        current.push({
          id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          product_id: product.id,
          variant_id: variant?.id || null,
          quantity,
          customizations,
          customization_hash: hash,
          customization_extra: customExtra,
          product,
          variant,
          name: product.name,
          slug: product.slug,
          variant_name: variant?.variant_name || null,
          image_url: primaryImage?.image_url || null,
        });
      }
      writeUserCart(activeUserKey, current);
      setItems(current.map(hydrateGuestItem));
      if (openDrawer) setDrawerOpen(true);
    },
    [requireAuthenticatedCart, customerProfile?.id, cartId, activeUserKey, loadAuthenticatedCart, setDrawerOpen]
  );

  const updateQuantity = useCallback(
    async (itemId, nextQuantity) => {
      requireAuthenticatedCart();
      if (customerProfile?.id && cartId && !String(itemId).startsWith('user-')) {
        await updateDbCartItemQuantity(itemId, nextQuantity);
        await loadAuthenticatedCart(customerProfile.id, activeUserKey);
      } else {
        const current = readUserCart(activeUserKey);
        const updated =
          nextQuantity <= 0
            ? current.filter((i) => i.id !== itemId)
            : current.map((i) => (i.id === itemId ? { ...i, quantity: nextQuantity } : i));
        writeUserCart(activeUserKey, updated);
        setItems(updated.map(hydrateGuestItem));
      }
    },
    [requireAuthenticatedCart, customerProfile?.id, cartId, activeUserKey, loadAuthenticatedCart]
  );

  const changeVariant = useCallback(
    async (itemId, newVariant) => {
      requireAuthenticatedCart();
      if (customerProfile?.id && cartId && !String(itemId).startsWith('user-')) {
        await updateDbCartItemVariant(itemId, newVariant?.id || null);
        await loadAuthenticatedCart(customerProfile.id, activeUserKey);
      } else {
        const current = readUserCart(activeUserKey);
        const updated = current.map((i) =>
          i.id === itemId
            ? {
                ...i,
                variant_id: newVariant?.id || null,
                variant: newVariant || null,
                variant_name: newVariant?.variant_name || null,
              }
            : i
        );
        writeUserCart(activeUserKey, updated);
        setItems(updated.map(hydrateGuestItem));
      }
    },
    [requireAuthenticatedCart, customerProfile?.id, cartId, activeUserKey, loadAuthenticatedCart]
  );

  const updateCustomizations = useCallback(
    async (itemId, customizations = []) => {
      requireAuthenticatedCart();
      const cleaned = (customizations || []).filter(
        (c) => c && c.option_key && c.value !== 'false' && String(c.value ?? '').trim() !== ''
      );
      const hash = buildCustomizationHash(cleaned);
      const targetItem = items.find((i) => i.id === itemId);

      if (customerProfile?.id && cartId && targetItem && !String(itemId).startsWith('user-')) {
        await updateDbCartItemCustomizations({
          cartId,
          cartItemId: itemId,
          productId: targetItem.product_id,
          variantId: targetItem.variant_id || null,
          customizations: cleaned,
          customizationHash: hash,
          quantity: targetItem.quantity,
        });
        await loadAuthenticatedCart(customerProfile.id, activeUserKey);
      } else {
        const current = readUserCart(activeUserKey);
        const updated = current.map((i) => {
          if (i.id !== itemId) return i;
          const customOptions = i.product?.product_customization_options || [];
          const customExtra = cleaned.reduce((sum, c) => {
            const opt = customOptions.find((o) => o.option_key === c.option_key && o.is_active !== false);
            if (!opt) return sum;
            if (opt.field_type === 'boolean' && String(c.value) !== 'true') return sum;
            return sum + Number(opt.extra_price || 0);
          }, 0);
          return {
            ...i,
            customizations: cleaned,
            customization_hash: hash,
            customization_extra: customExtra,
          };
        });
        writeUserCart(activeUserKey, updated);
        setItems(updated.map(hydrateGuestItem));
      }
    },
    [requireAuthenticatedCart, items, customerProfile?.id, cartId, activeUserKey, loadAuthenticatedCart]
  );

  const removeItem = useCallback(
    async (itemId) => {
      requireAuthenticatedCart();
      if (customerProfile?.id && cartId && !String(itemId).startsWith('user-')) {
        await removeDbCartItem(itemId);
        await loadAuthenticatedCart(customerProfile.id, activeUserKey);
      } else {
        const updated = readUserCart(activeUserKey).filter((i) => i.id !== itemId);
        writeUserCart(activeUserKey, updated);
        setItems(updated.map(hydrateGuestItem));
      }
    },
    [requireAuthenticatedCart, customerProfile?.id, cartId, activeUserKey, loadAuthenticatedCart]
  );

  const clearCart = useCallback(async () => {
    if (isAuthenticated && cartId) {
      await clearDbCart(cartId).catch(() => {});
    }
    if (activeUserKey) {
      writeUserCart(activeUserKey, []);
    }
    setItems([]);
  }, [isAuthenticated, cartId, activeUserKey]);

  const itemCount = useMemo(() => items.reduce((sum, i) => sum + Number(i.quantity || 0), 0), [items]);
  const subtotalEstimate = useMemo(() => roundMoney(items.reduce((sum, i) => sum + Number(i.line_subtotal || 0), 0)), [items]);
  const hasUnavailableItems = useMemo(() => items.some((i) => !i.availability?.available), [items]);

  const value = useMemo(
    () => ({
      items,
      itemCount,
      subtotalEstimate,
      hasUnavailableItems,
      loading,
      drawerOpen,
      setDrawerOpen,
      addItem,
      updateQuantity,
      changeVariant,
      updateCustomizations,
      removeItem,
      clearCart,
      refreshCart,
    }),
    [items, itemCount, subtotalEstimate, hasUnavailableItems, loading, drawerOpen, addItem, updateQuantity, changeVariant, updateCustomizations, removeItem, clearCart, refreshCart]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
