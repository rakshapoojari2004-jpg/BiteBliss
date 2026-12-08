import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';
import { fetchPublicBusinessSettings, fetchPublicCategories } from '../services/storefrontService';

const DEFAULT_SETTINGS = {
  store_name: 'Bite & Bliss',
  brand_tagline: 'Sweet Moments, Made Special',
  brand_description: 'Artisanal cakes, pastries, cupcakes, brownies, and fine desserts crafted for every celebration.',
  logo_url: null,
  contact_email: null,
  contact_phone: null,
  business_address: null,
  city: null,
  state: null,
  postal_code: null,
  country: 'India',
  currency_code: 'INR',
  currency_symbol: '₹',
  timezone: 'Asia/Kolkata',
  social_links: {},
  store_status: 'open',
  is_gst_registered: false,
  gstin: null,
  legal_business_name: null,
  fssai_number: null,
  pickup_enabled: false,
  pickup_address: null,
  pickup_instructions: null,
  default_cutoff_hours: 2,
  coupons_stackable: false,
};

const StoreContext = createContext(null);

export function StoreProvider({ children }) {
  const { user } = useAuth();
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  const refreshStore = useCallback(async () => {
    setLoading(true);
    try {
      const [s, cats] = await Promise.all([
        fetchPublicBusinessSettings().catch(() => null),
        fetchPublicCategories().catch(() => []),
      ]);
      if (s) {
        setSettings({ ...DEFAULT_SETTINGS, ...s });
      }
      setCategories(cats || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshStore();
  }, [refreshStore, user?.id]);

  const value = useMemo(
    () => ({
      settings,
      categories,
      topCategories: categories.filter((c) => !c.parent_id),
      loading,
      refreshStore,
    }),
    [settings, categories, loading, refreshStore]
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
