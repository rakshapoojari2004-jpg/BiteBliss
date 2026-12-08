import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';
import { addDbWishlistItem, fetchDbWishlist, removeDbWishlistItem } from '../services/customerService';

const USER_WISHLIST_PREFIX = 'bb_user_wishlist_v1_';
const WishlistContext = createContext(null);

function isMissingPhase2TableError(err) {
  const msg = String(err?.message || '');
  return err?.code === '42P01' || err?.code === 'PGRST205' || msg.includes('Could not find the table') || msg.includes('does not exist');
}

function getUserWishlistKey(userId) {
  return `${USER_WISHLIST_PREFIX}${userId || 'auth'}`;
}

function readUserWishlist(userId) {
  if (!userId) return [];
  try {
    const raw = localStorage.getItem(getUserWishlistKey(userId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeUserWishlist(userId, ids) {
  if (!userId) return;
  try {
    localStorage.setItem(getUserWishlistKey(userId), JSON.stringify(ids));
  } catch {
    // Ignore storage errors
  }
}

export function WishlistProvider({ children }) {
  const { user, customerProfile, isAuthenticated } = useAuth();
  const activeUserKey = isAuthenticated ? user?.id || customerProfile?.id || 'auth' : null;
  const [wishlistRows, setWishlistRows] = useState([]);
  const [localIds, setLocalIds] = useState([]);
  const [dbAvailable, setDbAvailable] = useState(true);
  const [loading, setLoading] = useState(false);

  const loadWishlist = useCallback(async (custId, uKey) => {
    if (!custId) {
      setWishlistRows([]);
      setLocalIds(readUserWishlist(uKey));
      return;
    }
    setLoading(true);
    try {
      const savedLocal = readUserWishlist(uKey);
      if (savedLocal.length > 0) {
        for (const pid of savedLocal) {
          await addDbWishlistItem(custId, pid);
        }
        writeUserWishlist(uKey, []);
        setLocalIds([]);
      }
      const rows = await fetchDbWishlist(custId);
      setWishlistRows(rows);
      setDbAvailable(true);
    } catch (err) {
      if (isMissingPhase2TableError(err)) {
        setDbAvailable(false);
        setLocalIds(readUserWishlist(uKey));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated && customerProfile?.id) {
      loadWishlist(customerProfile.id, activeUserKey);
    } else if (isAuthenticated) {
      setWishlistRows([]);
      setDbAvailable(false);
      setLocalIds(readUserWishlist(activeUserKey));
    } else {
      setWishlistRows([]);
      setLocalIds([]);
      setDbAvailable(true);
    }
  }, [isAuthenticated, customerProfile?.id, activeUserKey, loadWishlist]);

  const useDbWishlist = Boolean(isAuthenticated && customerProfile?.id && dbAvailable);

  const wishlistIds = useMemo(() => {
    if (!isAuthenticated) return [];
    if (useDbWishlist) {
      return wishlistRows.map((r) => r.product_id);
    }
    return localIds;
  }, [isAuthenticated, useDbWishlist, wishlistRows, localIds]);

  const isWishlisted = useCallback((productId) => wishlistIds.includes(productId), [wishlistIds]);

  const toggleWishlist = useCallback(
    async (productId) => {
      if (!isAuthenticated) {
        const err = new Error('Please sign in to like or save products.');
        err.code = 'AUTH_REQUIRED';
        throw err;
      }
      const exists = wishlistIds.includes(productId);
      if (useDbWishlist) {
        try {
          if (exists) {
            await removeDbWishlistItem(customerProfile.id, productId);
          } else {
            await addDbWishlistItem(customerProfile.id, productId);
          }
          await loadWishlist(customerProfile.id, activeUserKey);
          return !exists;
        } catch (err) {
          if (!isMissingPhase2TableError(err)) throw err;
          setDbAvailable(false);
        }
      }
      const current = readUserWishlist(activeUserKey);
      const existsLocal = current.includes(productId);
      const next = existsLocal ? current.filter((id) => id !== productId) : [...current, productId];
      writeUserWishlist(activeUserKey, next);
      setLocalIds(next);
      return !existsLocal;
    },
    [isAuthenticated, wishlistIds, useDbWishlist, customerProfile?.id, activeUserKey, loadWishlist]
  );

  const value = useMemo(
    () => ({
      wishlistRows,
      wishlistIds,
      useDbWishlist,
      loading,
      isWishlisted,
      toggleWishlist,
      refreshWishlist: () => isAuthenticated && customerProfile?.id && loadWishlist(customerProfile.id, activeUserKey),
    }),
    [wishlistRows, wishlistIds, useDbWishlist, loading, isWishlisted, toggleWishlist, isAuthenticated, customerProfile?.id, activeUserKey, loadWishlist]
  );

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}

export function useWishlist() {
  const ctx = useContext(WishlistContext);
  if (!ctx) throw new Error('useWishlist must be used inside WishlistProvider');
  return ctx;
}
