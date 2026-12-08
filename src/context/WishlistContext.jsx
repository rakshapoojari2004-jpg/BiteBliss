import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';
import { addDbWishlistItem, fetchDbWishlist, removeDbWishlistItem } from '../services/customerService';

const GUEST_WISHLIST_KEY = 'bb_guest_wishlist_v1';
const WishlistContext = createContext(null);

function isMissingPhase2TableError(err) {
  const msg = String(err?.message || '');
  return err?.code === '42P01' || err?.code === 'PGRST205' || msg.includes('Could not find the table') || msg.includes('does not exist');
}

function readGuestWishlist() {
  try {
    const raw = localStorage.getItem(GUEST_WISHLIST_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeGuestWishlist(ids) {
  try {
    localStorage.setItem(GUEST_WISHLIST_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage errors
  }
}

export function WishlistProvider({ children }) {
  const { customerProfile, isAuthenticated } = useAuth();
  const [wishlistRows, setWishlistRows] = useState([]);
  const [guestIds, setGuestIds] = useState(() => readGuestWishlist());
  const [dbAvailable, setDbAvailable] = useState(true);
  const [loading, setLoading] = useState(false);

  const loadWishlist = useCallback(async (custId) => {
    if (!custId) return;
    setLoading(true);
    try {
      const localIds = readGuestWishlist();
      if (localIds.length > 0) {
        for (const pid of localIds) {
          await addDbWishlistItem(custId, pid);
        }
        writeGuestWishlist([]);
        setGuestIds([]);
      }
      const rows = await fetchDbWishlist(custId);
      setWishlistRows(rows);
      setDbAvailable(true);
    } catch (err) {
      if (isMissingPhase2TableError(err)) {
        setDbAvailable(false);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated && customerProfile?.id) {
      loadWishlist(customerProfile.id);
    } else if (!isAuthenticated) {
      setWishlistRows([]);
      setDbAvailable(true);
      setGuestIds(readGuestWishlist());
    }
  }, [isAuthenticated, customerProfile?.id, loadWishlist]);

  const useDbWishlist = Boolean(isAuthenticated && customerProfile?.id && dbAvailable);

  const wishlistIds = useMemo(() => {
    if (useDbWishlist) {
      return wishlistRows.map((r) => r.product_id);
    }
    return guestIds;
  }, [useDbWishlist, wishlistRows, guestIds]);

  const isWishlisted = useCallback((productId) => wishlistIds.includes(productId), [wishlistIds]);

  const toggleWishlist = useCallback(
    async (productId) => {
      const exists = wishlistIds.includes(productId);
      if (useDbWishlist) {
        try {
          if (exists) {
            await removeDbWishlistItem(customerProfile.id, productId);
          } else {
            await addDbWishlistItem(customerProfile.id, productId);
          }
          await loadWishlist(customerProfile.id);
          return !exists;
        } catch (err) {
          if (!isMissingPhase2TableError(err)) throw err;
          setDbAvailable(false);
        }
      }
      const current = readGuestWishlist();
      const existsLocal = current.includes(productId);
      const next = existsLocal ? current.filter((id) => id !== productId) : [...current, productId];
      writeGuestWishlist(next);
      setGuestIds(next);
      return !existsLocal;
    },
    [wishlistIds, useDbWishlist, customerProfile?.id, loadWishlist]
  );

  const value = useMemo(
    () => ({
      wishlistRows,
      wishlistIds,
      useDbWishlist,
      loading,
      isWishlisted,
      toggleWishlist,
      refreshWishlist: () => customerProfile?.id && loadWishlist(customerProfile.id),
    }),
    [wishlistRows, wishlistIds, useDbWishlist, loading, isWishlisted, toggleWishlist, customerProfile?.id, loadWishlist]
  );

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}

export function useWishlist() {
  const ctx = useContext(WishlistContext);
  if (!ctx) throw new Error('useWishlist must be used inside WishlistProvider');
  return ctx;
}
