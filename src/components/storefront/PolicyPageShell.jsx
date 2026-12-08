import { Link, NavLink } from 'react-router-dom';
import { ChevronRight, ShieldCheck } from 'lucide-react';
import { useStore } from '../../context/StoreContext';

export const POLICY_NAV_ITEMS = [
  { label: 'Privacy Policy', to: '/privacy-policy' },
  { label: 'Terms & Conditions', to: '/terms' },
  { label: 'Refund & Cancellation Policy', to: '/refund-policy' },
  { label: 'Shipping & Delivery Policy', to: '/shipping-policy' },
  { label: 'Contact Us', to: '/contact-us' },
];

/**
 * Resolve business contact & legal values dynamically from StoreContext settings,
 * falling back to clearly marked placeholders when merchant details are not yet configured.
 */
export function useMerchantIdentity() {
  const { settings } = useStore();
  const brandName = settings?.store_name || 'Bite & Bliss';
  const legalName = settings?.legal_business_name || '[Legal Business Name — Update in Admin Settings]';
  const contactEmail = settings?.contact_email || '[Support Email — Update in Admin Settings]';
  const hasRealEmail = Boolean(settings?.contact_email);
  const contactPhone = settings?.contact_phone || '[Support Phone Number — Update in Admin Settings]';
  const hasRealPhone = Boolean(settings?.contact_phone);

  const addressParts = [
    settings?.business_address,
    settings?.city,
    settings?.state,
    settings?.postal_code,
    settings?.country,
  ].filter(Boolean);
  const businessAddress =
    addressParts.length > 0 ? addressParts.join(', ') : '[Registered Bakery / Business Address — Update in Admin Settings]';

  const fssaiNumber = settings?.fssai_number || '[FSSAI License Number — Update if applicable]';
  const gstDisplay =
    settings?.is_gst_registered && settings?.gstin
      ? settings.gstin
      : '[GSTIN — Applicable only upon GST registration]';

  return {
    settings,
    brandName,
    legalName,
    contactEmail,
    hasRealEmail,
    contactPhone,
    hasRealPhone,
    businessAddress,
    hasRealAddress: addressParts.length > 0,
    fssaiNumber,
    gstDisplay,
  };
}

export function PolicyPageShell({ eyebrow, title, subtitle, children }) {
  const { brandName, legalName } = useMerchantIdentity();

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-8">
      {/* Breadcrumb navigation */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-taupe">
        <Link to="/" className="hover:text-gold-light transition-colors">
          Home
        </Link>
        <ChevronRight className="w-3.5 h-3.5 text-gold-border" aria-hidden="true" />
        <span className="text-cream">{title}</span>
      </nav>

      {/* Editorial Header */}
      <header className="rounded-2xl bg-gradient-to-br from-charcoal via-charcoal to-raised border border-gold-border/80 p-6 sm:p-9 shadow-panel space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] uppercase tracking-[0.2em] text-gold font-semibold">{eyebrow}</p>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium bg-midnight/80 border border-gold-border/80 text-cream">
            <ShieldCheck className="w-3.5 h-3.5 text-gold" aria-hidden="true" />
            {brandName} Customer Information
          </span>
        </div>

        <h1 className="font-serif text-3xl sm:text-5xl font-semibold text-ivory leading-tight">{title}</h1>

        {subtitle && <p className="text-sm sm:text-base text-cream/90 leading-relaxed max-w-3xl">{subtitle}</p>}

        <div className="pt-2 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-taupe border-t border-gold-border/50">
          <span>
            Operated by: <strong className="text-cream font-medium">{legalName}</strong>
          </span>
          <span>
            Last Updated: <strong className="text-cream font-medium">[Effective Date: DD Month YYYY]</strong>
          </span>
        </div>
      </header>

      {/* Cross-navigation across all 5 compliance & support pages */}
      <nav
        aria-label="Store policies and support navigation"
        className="flex flex-wrap gap-2"
      >
        {POLICY_NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
                isActive
                  ? 'bg-gold/15 border-gold text-gold-light'
                  : 'bg-charcoal border-gold-border/70 text-cream hover:border-gold/70 hover:text-gold-light'
              }`
            }
          >
            {item.label}
          </NavLink>
        ))}
      </nav>

      {/* Page Content */}
      <div className="space-y-6">{children}</div>
    </div>
  );
}

export function PolicySection({ number, title, children }) {
  return (
    <section className="rounded-2xl bg-charcoal border border-gold-border/80 p-6 sm:p-8 shadow-panel space-y-3">
      <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-gold-light">
        {number ? `${number}. ` : ''}
        {title}
      </h2>
      <div className="space-y-3 text-sm sm:text-[15px] text-cream/95 leading-relaxed">{children}</div>
    </section>
  );
}

export function MerchantContactNote() {
  const { brandName, contactEmail, hasRealEmail, contactPhone, hasRealPhone, businessAddress } = useMerchantIdentity();

  return (
    <aside className="rounded-xl bg-midnight/80 border border-gold-border/80 p-5 space-y-2 text-xs sm:text-sm text-cream">
      <p className="font-semibold text-ivory">Need clarification regarding this policy?</p>
      <p className="text-taupe">
        Reach the {brandName} customer support team via our{' '}
        <Link to="/contact-us" className="text-gold-light underline hover:text-gold">
          Contact Us
        </Link>{' '}
        page or use the official channels below:
      </p>
      <ul className="space-y-1 pt-1 text-xs text-cream">
        <li>
          <span className="text-taupe">Email: </span>
          {hasRealEmail ? (
            <a href={`mailto:${contactEmail}`} className="text-gold-light hover:underline">
              {contactEmail}
            </a>
          ) : (
            <span className="text-gold-light">{contactEmail}</span>
          )}
        </li>
        <li>
          <span className="text-taupe">Phone: </span>
          {hasRealPhone ? (
            <a href={`tel:${contactPhone}`} className="text-gold-light hover:underline">
              {contactPhone}
            </a>
          ) : (
            <span className="text-gold-light">{contactPhone}</span>
          )}
        </li>
        <li>
          <span className="text-taupe">Address: </span>
          <span>{businessAddress}</span>
        </li>
      </ul>
    </aside>
  );
}
