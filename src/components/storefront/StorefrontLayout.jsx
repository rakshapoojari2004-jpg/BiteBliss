import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ChevronDown, Heart, Menu, Search, ShoppingBag, User, X } from 'lucide-react';
import emblemImg from '../../assets/emblem.png';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useStore } from '../../context/StoreContext';
import { useToast } from '../../context/ToastContext';
import { useWishlist } from '../../context/WishlistContext';
import { fetchPublicBanners, fetchPublicProducts } from '../../services/storefrontService';
import { AnnouncementBar } from './AnnouncementBar';
import { CartDrawer } from './CartDrawer';
import { Footer } from './Footer';

export function StorefrontLayout() {
  const { settings, categories, topCategories } = useStore();
  const { user, isAuthenticated, isAuthorizedAdmin, isAuthorizedStaff } = useAuth();
  const { itemCount, setDrawerOpen } = useCart();
  const { wishlistIds } = useWishlist();
  const toast = useToast();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [catMenuOpen, setCatMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [allSearchProducts, setAllSearchProducts] = useState([]);
  const [announcementBanner, setAnnouncementBanner] = useState(null);

  const location = useLocation();
  const navigate = useNavigate();
  const menuBtnRef = useRef(null);
  const searchInputRef = useRef(null);

  useEffect(() => {
    setMobileMenuOpen(false);
    setCatMenuOpen(false);
    setSearchOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    fetchPublicBanners()
      .then((list) => {
        const ann = list.find((b) => b.placement === 'announcement') || null;
        setAnnouncementBanner(ann);
      })
      .catch(() => {});
  }, [user?.id]);

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        menuBtnRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileMenuOpen]);

  // Debounced live search suggestions
  useEffect(() => {
    if (!searchOpen) return undefined;
    let active = true;
    const timer = setTimeout(async () => {
      const q = searchQuery.trim().toLowerCase();
      if (!q) {
        if (active) setSuggestions([]);
        return;
      }
      try {
        let pool = allSearchProducts;
        if (pool.length === 0) {
          pool = await fetchPublicProducts();
          if (active) setAllSearchProducts(pool);
        }
        const matched = pool
          .filter(
            (p) =>
              p.name.toLowerCase().includes(q) ||
              (p.short_description || '').toLowerCase().includes(q) ||
              (p.category?.name || '').toLowerCase().includes(q)
          )
          .slice(0, 5);
        if (active) setSuggestions(matched);
      } catch {
        if (active) setSuggestions([]);
      }
    }, 220);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [searchOpen, searchQuery, allSearchProducts]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const clean = searchQuery.trim();
    setSearchOpen(false);
    setMobileMenuOpen(false);
    navigate(clean ? `/search?q=${encodeURIComponent(clean)}` : '/search');
  };

  const navLinkClass = ({ isActive }) =>
    `text-sm transition-colors ${isActive ? 'text-gold-light font-medium' : 'text-ivory/90 hover:text-gold-light'}`;

  return (
    <div className="min-h-screen bg-midnight text-ivory flex flex-col">
      <AnnouncementBar announcementBanner={announcementBanner} />

      <header className="sticky top-0 z-30 bg-[#050505]/95 backdrop-blur border-b border-gold-border/70">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 h-16 sm:h-20 flex items-center justify-between gap-4">
          {/* Left: Mobile Menu + Brand */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              ref={menuBtnRef}
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden w-11 h-11 rounded-lg border border-gold-border flex items-center justify-center text-ivory hover:border-gold"
            >
              <Menu className="w-5 h-5" />
            </button>

            <Link to="/" className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full overflow-hidden border border-gold/80 bg-midnight shrink-0">
                <img
                  src={settings?.logo_url || emblemImg}
                  alt={`${settings?.store_name || 'Bite & Bliss'} emblem`}
                  className="w-full h-full object-cover scale-110"
                />
              </div>
              <div className="min-w-0">
                <span className="block font-serif text-xl sm:text-2xl font-semibold text-gold-light leading-none truncate">
                  {settings?.store_name || 'Bite & Bliss'}
                </span>
                <span className="hidden sm:block text-[10px] uppercase tracking-[0.2em] text-taupe mt-1">
                  Luxury Patisserie
                </span>
              </div>
            </Link>
          </div>

          {/* Center: Desktop Navigation */}
          <nav aria-label="Main storefront navigation" className="hidden lg:flex items-center gap-7">
            <NavLink to="/" end className={navLinkClass}>
              Home
            </NavLink>
            <NavLink to="/shop" className={navLinkClass}>
              Shop
            </NavLink>

            <div
              className="relative"
              onMouseEnter={() => setCatMenuOpen(true)}
              onMouseLeave={() => setCatMenuOpen(false)}
            >
              <button
                type="button"
                onClick={() => setCatMenuOpen((o) => !o)}
                aria-expanded={catMenuOpen}
                className="inline-flex items-center gap-1 text-sm text-ivory/90 hover:text-gold-light py-2"
              >
                Categories <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              </button>

              {catMenuOpen && (
                <div className="absolute left-0 top-full pt-1 w-64 z-40">
                  <div className="rounded-xl bg-raised border border-gold-border shadow-panel p-2 space-y-1">
                    {topCategories.length === 0 ? (
                      <Link
                        to="/shop"
                        className="block px-3 py-2 rounded-lg text-xs text-cream hover:bg-surface hover:text-gold-light"
                      >
                        Browse All Products
                      </Link>
                    ) : (
                      topCategories.map((cat) => {
                        const subs = categories.filter((c) => c.parent_id === cat.id);
                        return (
                          <div key={cat.id}>
                            <Link
                              to={`/category/${cat.slug}`}
                              className="block px-3 py-2 rounded-lg text-sm font-medium text-ivory hover:bg-surface hover:text-gold-light"
                            >
                              {cat.name}
                            </Link>
                            {subs.length > 0 && (
                              <div className="pl-4 space-y-0.5 pb-1">
                                {subs.map((sub) => (
                                  <Link
                                    key={sub.id}
                                    to={`/category/${sub.slug}`}
                                    className="block px-3 py-1 rounded text-xs text-cream hover:text-gold-light"
                                  >
                                    {sub.name}
                                  </Link>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            <NavLink to="/collections" className={navLinkClass}>
              Collections
            </NavLink>
            <NavLink to="/offers" className={navLinkClass}>
              Offers
            </NavLink>
          </nav>

          {/* Right: Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2.5">
            <button
              type="button"
              onClick={() => {
                setSearchOpen((prev) => !prev);
                setTimeout(() => searchInputRef.current?.focus(), 50);
              }}
              aria-label="Search desserts"
              aria-expanded={searchOpen}
              className="w-11 h-11 rounded-lg border border-transparent hover:border-gold-border flex items-center justify-center text-ivory hover:text-gold-light transition-colors"
            >
              <Search className="w-5 h-5" />
            </button>

            <Link
              to="/wishlist"
              aria-label={`Wishlist (${wishlistIds.length} saved)`}
              className="relative w-11 h-11 rounded-lg border border-transparent hover:border-gold-border flex items-center justify-center text-ivory hover:text-gold-light transition-colors"
            >
              <Heart className="w-5 h-5" />
              {wishlistIds.length > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[17px] h-[17px] px-1 rounded-full bg-raised border border-gold text-gold-light text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {wishlistIds.length}
                </span>
              )}
            </Link>

            <Link
              to={isAuthenticated ? '/account' : '/login'}
              aria-label={isAuthenticated ? 'Customer account' : 'Sign in'}
              className="hidden sm:flex w-11 h-11 rounded-lg border border-transparent hover:border-gold-border items-center justify-center text-ivory hover:text-gold-light transition-colors"
            >
              <User className="w-5 h-5" />
            </Link>

            {isAuthorizedStaff && (
              <Link
                to="/staff/dashboard"
                className="hidden md:inline-flex items-center px-3 py-1.5 rounded border border-gold-border text-xs text-cream hover:border-gold hover:text-gold-light"
              >
                Staff
              </Link>
            )}

            {isAuthorizedAdmin && (
              <Link
                to="/admin"
                className="hidden md:inline-flex items-center px-3 py-1.5 rounded border border-gold/50 text-xs text-gold-light hover:bg-gold/10"
              >
                Admin
              </Link>
            )}

            <button
              type="button"
              onClick={() => {
                if (!isAuthenticated) {
                  toast.info('Please sign in to view your shopping bag.');
                  navigate('/login', { state: { from: { pathname: '/cart' } } });
                  return;
                }
                setDrawerOpen(true);
              }}
              aria-label={`Shopping bag (${itemCount} items)`}
              className="relative h-11 px-3 rounded-lg bg-charcoal border border-gold-border hover:border-gold flex items-center gap-2 text-ivory hover:text-gold-light transition-colors"
            >
              <ShoppingBag className="w-4 h-4 text-gold" aria-hidden="true" />
              <span className="text-xs font-semibold tabular-nums">{itemCount}</span>
            </button>
          </div>
        </div>

        {/* Expandable Search Bar */}
        {searchOpen && (
          <div className="border-t border-gold-border/60 bg-charcoal px-4 sm:px-6 lg:px-10 py-3">
            <form onSubmit={handleSearchSubmit} className="max-w-3xl mx-auto relative">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-taupe absolute left-3.5 top-3.5" aria-hidden="true" />
                  <input
                    ref={searchInputRef}
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search cakes, chocolate truffle, pastries, eggless..."
                    aria-label="Search products"
                    className="w-full h-11 rounded-[5px] bg-midnight border border-gold-border pl-10 pr-10 text-sm text-ivory placeholder:text-taupe focus:border-gold focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      className="absolute right-3 top-3 text-taupe hover:text-ivory"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  className="h-11 px-5 rounded-[5px] bg-gold text-midnight text-sm font-semibold hover:bg-gold-light"
                >
                  Search
                </button>
              </div>

              {suggestions.length > 0 && (
                <div className="mt-2 rounded-lg bg-raised border border-gold-border divide-y divide-gold-border/40 overflow-hidden shadow-panel">
                  {suggestions.map((s) => (
                    <Link
                      key={s.id}
                      to={`/product/${s.slug}`}
                      onClick={() => setSearchOpen(false)}
                      className="flex items-center justify-between px-4 py-2.5 text-sm hover:bg-surface"
                    >
                      <span className="text-ivory font-medium">{s.name}</span>
                      <span className="text-xs text-taupe">{s.category?.name}</span>
                    </Link>
                  ))}
                </div>
              )}
            </form>
          </div>
        )}
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex" role="dialog" aria-modal="true" aria-label="Mobile menu">
          <div className="fixed inset-0 bg-black/75" onClick={() => setMobileMenuOpen(false)} aria-hidden="true" />
          <aside className="relative z-10 w-80 max-w-[85vw] bg-charcoal border-r border-gold-border h-full flex flex-col">
            <div className="flex items-center justify-between px-4 py-4 border-b border-gold-border/70">
              <span className="font-serif text-2xl font-semibold text-gold-light">
                {settings?.store_name || 'Bite & Bliss'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  menuBtnRef.current?.focus();
                }}
                aria-label="Close navigation menu"
                className="p-2 rounded text-cream hover:text-ivory"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 border-b border-gold-border/50">
              <form onSubmit={handleSearchSubmit} className="flex gap-2">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search desserts..."
                  aria-label="Search desserts"
                  className="flex-1 h-11 rounded-[5px] bg-midnight border border-gold-border px-3 text-sm text-ivory placeholder:text-taupe"
                />
                <button
                  type="submit"
                  aria-label="Submit search"
                  className="w-11 h-11 rounded-[5px] bg-gold text-midnight flex items-center justify-center"
                >
                  <Search className="w-4 h-4" />
                </button>
              </form>
            </div>

            <nav aria-label="Mobile navigation" className="flex-1 overflow-y-auto p-4 space-y-2">
              <Link to="/" className="block px-3 py-2.5 rounded-lg text-sm font-medium text-ivory hover:bg-raised">
                Home
              </Link>
              <Link to="/shop" className="block px-3 py-2.5 rounded-lg text-sm font-medium text-ivory hover:bg-raised">
                Shop All Desserts
              </Link>
              <Link to="/collections" className="block px-3 py-2.5 rounded-lg text-sm font-medium text-ivory hover:bg-raised">
                Collections
              </Link>
              <Link to="/offers" className="block px-3 py-2.5 rounded-lg text-sm font-medium text-ivory hover:bg-raised">
                Offers &amp; Coupons
              </Link>

              {topCategories.length > 0 && (
                <div className="pt-3 border-t border-gold-border/50 space-y-1">
                  <p className="px-3 text-[11px] uppercase tracking-[0.16em] text-taupe">Categories</p>
                  {topCategories.map((cat) => (
                    <Link
                      key={cat.id}
                      to={`/category/${cat.slug}`}
                      className="block px-3 py-2 rounded-lg text-sm text-cream hover:bg-raised hover:text-gold-light"
                    >
                      {cat.name}
                    </Link>
                  ))}
                </div>
              )}

              <div className="pt-3 border-t border-gold-border/50 space-y-1">
                <Link to="/wishlist" className="block px-3 py-2.5 rounded-lg text-sm text-ivory hover:bg-raised">
                  Wishlist ({wishlistIds.length})
                </Link>
                <Link to="/cart" className="block px-3 py-2.5 rounded-lg text-sm text-ivory hover:bg-raised">
                  Shopping Bag ({itemCount})
                </Link>
                <Link
                  to={isAuthenticated ? '/account' : '/login'}
                  className="block px-3 py-2.5 rounded-lg text-sm text-gold-light hover:bg-raised"
                >
                  {isAuthenticated ? 'My Account & Orders' : 'Sign In / Register'}
                </Link>
                {isAuthorizedStaff && (
                  <Link to="/staff/dashboard" className="block px-3 py-2.5 rounded-lg text-sm text-cream hover:bg-raised">
                    Staff Operations Portal
                  </Link>
                )}
                {isAuthorizedAdmin && (
                  <Link to="/admin" className="block px-3 py-2.5 rounded-lg text-sm text-gold hover:bg-raised">
                    Admin Atelier Panel
                  </Link>
                )}
                <Link to="/track-order" className="block px-3 py-2.5 rounded-lg text-sm text-cream hover:bg-raised">
                  Track Order
                </Link>
              </div>
            </nav>
          </aside>
        </div>
      )}

      <main className="flex-1">
        <Outlet />
      </main>

      <Footer />
      <CartDrawer />
    </div>
  );
}
