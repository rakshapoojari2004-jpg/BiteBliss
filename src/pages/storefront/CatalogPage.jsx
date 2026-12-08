import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { CakeSlice, Filter, Search, SlidersHorizontal, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import { fetchPublicCollections, fetchPublicProducts } from '../../services/storefrontService';
import { Button, EmptyState, ErrorBanner, LoadingState } from '../../components/common/UI';
import { ProductCard } from '../../components/storefront/ProductCard';
import { getErrorMessage } from '../../utils/formatters';
import {
  computeVariantAndProductPricing,
  getProductAvailability,
  getProductRatingSummary,
} from '../../utils/pricing';

const PAGE_SIZE = 12;

export function CatalogPage({ mode = 'shop' }) {
  const { slug } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { session, user } = useAuth();
  const { settings, categories, topCategories } = useStore();

  const [products, setProducts] = useState([]);
  const [collections, setCollections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Local debounced search text
  const urlQuery = searchParams.get('q') || '';
  const [searchInput, setSearchInput] = useState(urlQuery);

  // Filter states
  const [selectedCategorySlug, setSelectedCategorySlug] = useState(mode === 'category' ? slug || '' : searchParams.get('category') || '');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [discountedOnly, setDiscountedOnly] = useState(false);
  const [egglessOnly, setEgglessOnly] = useState(false);
  const [customizableOnly, setCustomizableOnly] = useState(false);
  const [selectedFlavour, setSelectedFlavour] = useState('');
  const [minRating, setMinRating] = useState('');
  const [sortBy, setSortBy] = useState(searchParams.get('sort') || 'featured');
  const [page, setPage] = useState(1);

  useEffect(() => {
    setSearchInput(urlQuery);
  }, [urlQuery]);

  useEffect(() => {
    if (mode === 'category') {
      setSelectedCategorySlug(slug || '');
    } else {
      setSelectedCategorySlug(searchParams.get('category') || '');
    }
    setPage(1);
  }, [mode, slug, searchParams]);

  // Debounce search input -> URL param
  useEffect(() => {
    const timer = setTimeout(() => {
      const current = searchParams.get('q') || '';
      if (searchInput.trim() !== current) {
        const next = new URLSearchParams(searchParams);
        if (searchInput.trim()) {
          next.set('q', searchInput.trim());
        } else {
          next.delete('q');
        }
        setSearchParams(next, { replace: true });
        setPage(1);
      }
    }, 280);
    return () => clearTimeout(timer);
  }, [searchInput, searchParams, setSearchParams]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [prods, cols] = await Promise.all([
        fetchPublicProducts(),
        mode === 'collection' ? fetchPublicCollections().catch(() => []) : Promise.resolve([]),
      ]);
      setProducts(prods);
      setCollections(cols);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load catalogue.'));
    } finally {
      setLoading(false);
    }
  }, [mode]);

  useEffect(() => {
    load();
  }, [load, user?.id, session?.user?.id]);

  const activeCategory = useMemo(
    () => (mode === 'category' && slug ? categories.find((c) => c.slug === slug) : null),
    [mode, slug, categories]
  );

  const activeCollection = useMemo(() => {
    if (mode !== 'collection' || !slug) return null;
    const dbCol = collections.find((c) => c.slug === slug);
    if (dbCol) return { ...dbCol, type: 'db' };

    const smartMap = {
      'signature-collection': { name: 'Signature Collection', description: 'Featured artisanal creations crafted by Bite & Bliss.', type: 'featured' },
      bestsellers: { name: 'Bestsellers', description: 'Our most-requested cakes, pastries, and desserts.', type: 'bestseller' },
      'eggless-selection': { name: 'Eggless Selection', description: 'Delightful desserts available with eggless preparation.', type: 'eggless' },
      'celebration-custom-cakes': { name: 'Celebration & Custom Cakes', description: 'Customizable cakes for birthdays, anniversaries, and milestones.', type: 'customizable' },
      'seasonal-offers': { name: 'Seasonal & Special Offers', description: 'Active discounted patisserie selections.', type: 'discounted' },
    };
    return smartMap[slug] ? { slug, ...smartMap[slug] } : null;
  }, [mode, slug, collections]);

  useEffect(() => {
    const titlePrefix =
      activeCategory?.name ||
      activeCollection?.name ||
      (mode === 'search' ? (urlQuery ? `Search: ${urlQuery}` : 'Search Desserts') : 'Shop All Desserts');
    document.title = `${titlePrefix} — ${settings?.store_name || 'Bite & Bliss'}`;
  }, [activeCategory?.name, activeCollection?.name, mode, urlQuery, settings?.store_name]);

  // Distinct flavours from active variants
  const availableFlavours = useMemo(() => {
    const set = new Set();
    products.forEach((p) => {
      (p.product_variants || []).forEach((v) => {
        if (v.is_active !== false && v.flavour) {
          set.add(v.flavour.trim());
        }
      });
    });
    return Array.from(set).sort();
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    const minP = minPrice !== '' ? Number(minPrice) : null;
    const maxP = maxPrice !== '' ? Number(maxPrice) : null;
    const minR = minRating !== '' ? Number(minRating) : null;

    let list = products.filter((p) => {
      // Collection scope
      if (mode === 'collection' && activeCollection) {
        if (activeCollection.type === 'db') {
          const ids = new Set((activeCollection.collection_products || []).map((cp) => cp.product_id));
          if (!ids.has(p.id)) return false;
        } else if (activeCollection.type === 'featured' && !p.is_featured) {
          return false;
        } else if (activeCollection.type === 'bestseller' && !p.is_bestseller) {
          return false;
        } else if (activeCollection.type === 'eggless' && !p.supports_eggless && !(p.product_variants || []).some((v) => v.is_eggless)) {
          return false;
        } else if (activeCollection.type === 'customizable' && !p.is_customizable) {
          return false;
        } else if (activeCollection.type === 'discounted' && !computeVariantAndProductPricing(p).hasDiscount) {
          return false;
        }
      }

      // Category / Subcategory filter
      if (selectedCategorySlug) {
        const catMatch =
          p.category?.slug === selectedCategorySlug || p.subcategory?.slug === selectedCategorySlug;
        if (!catMatch) return false;
      }

      // Search text
      if (q) {
        const variantText = (p.product_variants || [])
          .map((v) => `${v.variant_name || ''} ${v.flavour || ''} ${v.weight_label || ''}`)
          .join(' ');
        const haystack = `${p.name} ${p.short_description || ''} ${p.description || ''} ${p.category?.name || ''} ${p.subcategory?.name || ''} ${variantText}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      const defaultVar = (p.product_variants || []).find((v) => v.is_active !== false && v.is_available !== false) || null;
      const pricing = computeVariantAndProductPricing(p, defaultVar);
      const avail = getProductAvailability(p, defaultVar);
      const rating = getProductRatingSummary(p);

      if (minP !== null && !Number.isNaN(minP) && pricing.effectiveUnitPrice < minP) return false;
      if (maxP !== null && !Number.isNaN(maxP) && pricing.effectiveUnitPrice > maxP) return false;
      if (inStockOnly && !avail.available) return false;
      if (discountedOnly && !pricing.hasDiscount) return false;
      if (egglessOnly && !p.supports_eggless && !(p.product_variants || []).some((v) => v.is_eggless)) return false;
      if (customizableOnly && !p.is_customizable) return false;
      if (selectedFlavour && !(p.product_variants || []).some((v) => (v.flavour || '').toLowerCase() === selectedFlavour.toLowerCase())) {
        return false;
      }
      if (minR !== null && (rating.count === 0 || rating.average < minR)) return false;

      return true;
    });

    // Sort
    list = [...list].sort((a, b) => {
      const pa = computeVariantAndProductPricing(a);
      const pb = computeVariantAndProductPricing(b);
      if (sortBy === 'price_asc') return pa.effectiveUnitPrice - pb.effectiveUnitPrice;
      if (sortBy === 'price_desc') return pb.effectiveUnitPrice - pa.effectiveUnitPrice;
      if (sortBy === 'name_asc') return a.name.localeCompare(b.name);
      if (sortBy === 'discount_desc') return pb.discountPercent - pa.discountPercent;
      if (sortBy === 'newest') return new Date(b.created_at) - new Date(a.created_at);
      if (sortBy === 'bestsellers') return Number(b.is_bestseller) - Number(a.is_bestseller);
      // 'featured' default
      return Number(b.is_featured) - Number(a.is_featured) || Number(b.is_bestseller) - Number(a.is_bestseller);
    });

    return list;
  }, [
    products,
    mode,
    activeCollection,
    selectedCategorySlug,
    searchInput,
    minPrice,
    maxPrice,
    inStockOnly,
    discountedOnly,
    egglessOnly,
    customizableOnly,
    selectedFlavour,
    minRating,
    sortBy,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const paginatedProducts = filteredProducts.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const resetFilters = () => {
    setSearchInput('');
    if (mode !== 'category') setSelectedCategorySlug('');
    setMinPrice('');
    setMaxPrice('');
    setInStockOnly(false);
    setDiscountedOnly(false);
    setEgglessOnly(false);
    setCustomizableOnly(false);
    setSelectedFlavour('');
    setMinRating('');
    setPage(1);
    setSearchParams({}, { replace: true });
  };

  const subcategoriesForSelected = useMemo(() => {
    const parent = categories.find((c) => c.slug === selectedCategorySlug && !c.parent_id);
    if (!parent) return [];
    return categories.filter((c) => c.parent_id === parent.id);
  }, [categories, selectedCategorySlug]);

  const filterPanel = (
    <div className="space-y-6 text-sm">
      <div className="flex items-center justify-between">
        <h2 className="font-serif text-xl font-semibold text-ivory flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-gold" aria-hidden="true" /> Filters
        </h2>
        <button type="button" onClick={resetFilters} className="text-xs text-gold hover:underline">
          Reset All
        </button>
      </div>

      {/* Category Filter */}
      {topCategories.length > 0 && (
        <div className="space-y-2 border-t border-gold-border/50 pt-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-gold-light">Category</p>
          <div className="space-y-1.5">
            {mode !== 'category' && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCategorySlug('');
                  setPage(1);
                }}
                className={`block w-full text-left px-2.5 py-1.5 rounded text-xs ${
                  !selectedCategorySlug ? 'bg-gold/15 text-gold-light font-medium' : 'text-cream hover:text-ivory'
                }`}
              >
                All Categories
              </button>
            )}
            {topCategories.map((c) => (
              <Link
                key={c.id}
                to={`/category/${c.slug}`}
                className={`block px-2.5 py-1.5 rounded text-xs ${
                  selectedCategorySlug === c.slug ? 'bg-gold/15 text-gold-light font-medium' : 'text-cream hover:text-ivory'
                }`}
              >
                {c.name}
              </Link>
            ))}
          </div>
          {subcategoriesForSelected.length > 0 && (
            <div className="pt-2 pl-3 space-y-1 border-l border-gold-border/50">
              <p className="text-[11px] uppercase tracking-wider text-taupe">Subcategories</p>
              {subcategoriesForSelected.map((sub) => (
                <Link
                  key={sub.id}
                  to={`/category/${sub.slug}`}
                  className="block py-1 text-xs text-cream hover:text-gold-light"
                >
                  {sub.name}
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Price Range */}
      <div className="space-y-2 border-t border-gold-border/50 pt-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-gold-light">Price Range (₹)</p>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            min="0"
            placeholder="Min ₹"
            aria-label="Minimum price"
            value={minPrice}
            onChange={(e) => {
              setMinPrice(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-[5px] bg-midnight border border-gold-border px-2.5 text-xs text-ivory placeholder:text-taupe"
          />
          <input
            type="number"
            min="0"
            placeholder="Max ₹"
            aria-label="Maximum price"
            value={maxPrice}
            onChange={(e) => {
              setMaxPrice(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-[5px] bg-midnight border border-gold-border px-2.5 text-xs text-ivory placeholder:text-taupe"
          />
        </div>
      </div>

      {/* Attributes */}
      <div className="space-y-2.5 border-t border-gold-border/50 pt-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-gold-light">Preferences</p>
        {[
          { label: 'In Stock Only', checked: inStockOnly, set: setInStockOnly },
          { label: 'On Discount', checked: discountedOnly, set: setDiscountedOnly },
          { label: 'Eggless Available', checked: egglessOnly, set: setEgglessOnly },
          { label: 'Customizable', checked: customizableOnly, set: setCustomizableOnly },
        ].map((f) => (
          <label key={f.label} className="flex items-center gap-2.5 text-xs text-cream cursor-pointer">
            <input
              type="checkbox"
              checked={f.checked}
              onChange={(e) => {
                f.set(e.target.checked);
                setPage(1);
              }}
              className="h-4 w-4 accent-[#C9A45C]"
            />
            <span>{f.label}</span>
          </label>
        ))}
      </div>

      {/* Flavour */}
      {availableFlavours.length > 0 && (
        <div className="space-y-2 border-t border-gold-border/50 pt-4">
          <label htmlFor="filter-flavour" className="block text-xs font-semibold uppercase tracking-wider text-gold-light">
            Flavour
          </label>
          <select
            id="filter-flavour"
            value={selectedFlavour}
            onChange={(e) => {
              setSelectedFlavour(e.target.value);
              setPage(1);
            }}
            className="w-full h-10 rounded-[5px] bg-midnight border border-gold-border px-2.5 text-xs text-ivory"
          >
            <option value="">All Flavours</option>
            {availableFlavours.map((fl) => (
              <option key={fl} value={fl}>
                {fl}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Rating */}
      <div className="space-y-2 border-t border-gold-border/50 pt-4">
        <label htmlFor="filter-rating" className="block text-xs font-semibold uppercase tracking-wider text-gold-light">
          Minimum Rating
        </label>
        <select
          id="filter-rating"
          value={minRating}
          onChange={(e) => {
            setMinRating(e.target.value);
            setPage(1);
          }}
          className="w-full h-10 rounded-[5px] bg-midnight border border-gold-border px-2.5 text-xs text-ivory"
        >
          <option value="">Any Rating</option>
          <option value="4">4★ &amp; Above</option>
          <option value="3">3★ &amp; Above</option>
        </select>
      </div>
    </div>
  );

  const headingTitle =
    activeCategory?.name ||
    activeCollection?.name ||
    (mode === 'search' ? 'Search Results' : 'Patisserie Catalogue');

  const headingDesc =
    activeCategory?.description ||
    activeCollection?.description ||
    'Handcrafted cakes, pastries, cupcakes, brownies, and fine desserts.';

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-12 space-y-8">
      {/* Page Banner / Header */}
      <div className="rounded-2xl bg-charcoal border border-gold-border/80 p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <nav aria-label="Breadcrumb" className="text-xs text-taupe flex items-center gap-2">
            <Link to="/" className="hover:text-gold-light">Home</Link>
            <span>/</span>
            <span className="text-gold-light">{headingTitle}</span>
          </nav>
          <h1 className="font-serif text-3xl sm:text-5xl font-semibold text-ivory">{headingTitle}</h1>
          <p className="text-sm text-cream leading-relaxed">{headingDesc}</p>
        </div>
        {activeCategory?.image_url && (
          <img
            src={activeCategory.image_url}
            alt={activeCategory.name}
            className="w-full md:w-52 h-32 rounded-xl object-cover border border-gold-border"
          />
        )}
      </div>

      {/* Top Search & Sort Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-charcoal border border-gold-border/70 p-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-taupe absolute left-3.5 top-3.5" aria-hidden="true" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              setPage(1);
            }}
            placeholder="Search by dessert name, flavour, or category..."
            aria-label="Filter catalogue by search query"
            className="w-full h-11 rounded-[5px] bg-midnight border border-gold-border pl-10 pr-10 text-sm text-ivory placeholder:text-taupe focus:border-gold focus:outline-none"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => setSearchInput('')}
              aria-label="Clear search query"
              className="absolute right-3 top-3 text-taupe hover:text-ivory"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3">
          <button
            type="button"
            onClick={() => setMobileFiltersOpen(true)}
            className="lg:hidden h-11 px-4 rounded-[5px] border border-gold-border bg-raised text-xs font-medium text-ivory inline-flex items-center gap-2"
          >
            <Filter className="w-4 h-4 text-gold" /> Filters
          </button>

          <div className="flex items-center gap-2">
            <label htmlFor="catalog-sort" className="text-xs text-taupe hidden sm:inline">
              Sort:
            </label>
            <select
              id="catalog-sort"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(1);
              }}
              className="h-11 rounded-[5px] bg-midnight border border-gold-border px-3 text-xs text-ivory focus:border-gold focus:outline-none"
            >
              <option value="featured">Featured</option>
              <option value="bestsellers">Bestsellers</option>
              <option value="newest">Newest</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="name_asc">Name: A to Z</option>
              <option value="discount_desc">Highest Discount</option>
            </select>
          </div>
        </div>
      </div>

      <ErrorBanner message={error} onRetry={load} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Desktop Sidebar Filters */}
        <aside className="hidden lg:block lg:col-span-3 rounded-xl bg-charcoal border border-gold-border/80 p-5 sticky top-24">
          {filterPanel}
        </aside>

        {/* Product Grid */}
        <div className="lg:col-span-9 space-y-6">
          <div className="flex items-center justify-between text-xs text-taupe">
            <p className="tabular-nums">
              Showing {paginatedProducts.length} of {filteredProducts.length} creation{filteredProducts.length === 1 ? '' : 's'}
            </p>
            {searchInput.trim() && (
              <p>
                Results for <span className="text-gold-light font-medium">&ldquo;{searchInput.trim()}&rdquo;</span>
              </p>
            )}
          </div>

          {loading ? (
            <LoadingState message="Preparing patisserie showcase..." />
          ) : paginatedProducts.length === 0 ? (
            <EmptyState
              title="No matching desserts found"
              description={
                products.length === 0
                  ? 'No active products are published in the store catalogue yet.'
                  : 'Try adjusting your search keywords or clearing active filters.'
              }
              action={
                products.length > 0 && (
                  <Button variant="secondary" onClick={resetFilters}>
                    Clear Search &amp; Filters
                  </Button>
                )
              }
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
              {paginatedProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <nav aria-label="Catalogue pagination" className="flex items-center justify-center gap-2 pt-4">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <span className="text-xs text-cream px-3 tabular-nums">
                Page {page} of {totalPages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </Button>
            </nav>
          )}
        </div>
      </div>

      {/* Mobile Filters Modal/Drawer */}
      {mobileFiltersOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex justify-end" role="dialog" aria-modal="true" aria-label="Catalogue Filters">
          <div className="fixed inset-0 bg-black/75" onClick={() => setMobileFiltersOpen(false)} aria-hidden="true" />
          <div className="relative z-10 w-80 max-w-[85vw] bg-raised border-l border-gold-border h-full overflow-y-auto p-5">
            <div className="flex justify-end mb-2">
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                aria-label="Close filters"
                className="p-2 rounded text-cream hover:text-ivory"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {filterPanel}
            <div className="mt-6 pt-4 border-t border-gold-border">
              <Button className="w-full" onClick={() => setMobileFiltersOpen(false)}>
                View {filteredProducts.length} Results
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
