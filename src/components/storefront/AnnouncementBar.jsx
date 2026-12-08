import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';

export function AnnouncementBar({ announcementBanner = null }) {
  const { settings } = useStore();
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  let message = null;
  let linkTo = '/offers';
  let linkLabel = 'View Offers';

  if (settings.store_status && settings.store_status !== 'open') {
    message =
      settings.store_status === 'maintenance'
        ? 'Our patisserie storefront is undergoing scheduled maintenance. Ordering is temporarily paused.'
        : 'Bite & Bliss is temporarily closed for new online orders.';
    linkTo = '/delivery-info';
    linkLabel = 'Store Info';
  } else if (announcementBanner) {
    message = announcementBanner.short_description || announcementBanner.title;
    linkTo = announcementBanner.link_destination || '/offers';
    linkLabel = 'Explore';
  } else if (settings.brand_tagline) {
    message = `${settings.store_name || 'Bite & Bliss'} — ${settings.brand_tagline}`;
    linkTo = '/shop';
    linkLabel = 'Explore Menu';
  }

  if (!message) return null;

  return (
    <div className="bg-[#050505] border-b border-gold-border/60 text-ivory text-xs">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 min-h-[34px] py-1.5 flex items-center justify-between gap-3">
        <div className="w-6 hidden sm:block" aria-hidden="true" />
        <p className="flex items-center justify-center gap-2 text-center flex-wrap leading-snug">
          <Sparkles className="w-3.5 h-3.5 text-gold shrink-0" aria-hidden="true" />
          <span className="text-cream">{message}</span>
          {linkTo && (
            <Link
              to={linkTo}
              className="text-gold-light font-medium underline underline-offset-4 hover:text-gold transition-colors"
            >
              {linkLabel}
            </Link>
          )}
        </p>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss announcement"
          className="p-1 rounded text-taupe hover:text-ivory shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
