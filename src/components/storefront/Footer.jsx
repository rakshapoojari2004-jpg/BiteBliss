import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, MapPin, Phone, CheckCircle2 } from 'lucide-react';
import emblemImg from '../../assets/emblem.png';
import { useStore } from '../../context/StoreContext';
import { subscribeNewsletter } from '../../services/storefrontService';
import { getErrorMessage } from '../../utils/formatters';

export function Footer() {
  const { settings, topCategories } = useStore();
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  const handleSubscribe = async (e) => {
    e.preventDefault();
    setFeedback({ type: '', message: '' });
    if (!email.trim() || !/^[^@]+@[^@]+\.[^@]+$/.test(email.trim())) {
      setFeedback({ type: 'error', message: 'Please enter a valid email address.' });
      return;
    }
    if (!consent) {
      setFeedback({ type: 'error', message: 'Please confirm consent to receive updates.' });
      return;
    }
    setSubmitting(true);
    try {
      const res = await subscribeNewsletter(email);
      setEmail('');
      setConsent(false);
      setFeedback({
        type: 'success',
        message: res.alreadySubscribed
          ? 'This email is already subscribed to Bite & Bliss updates.'
          : 'Thank you for joining the Bite & Bliss patisserie list.',
      });
    } catch (err) {
      setFeedback({ type: 'error', message: getErrorMessage(err, 'Subscription unavailable right now.') });
    } finally {
      setSubmitting(false);
    }
  };

  const socials = settings?.social_links || {};
  const hasSocials = Boolean(socials.instagram || socials.facebook || socials.whatsapp);

  return (
    <footer className="bg-[#050505] border-t border-gold-border/80 text-cream mt-16">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-14">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10">
          {/* Brand Column */}
          <div className="lg:col-span-4 space-y-4">
            <Link to="/" className="inline-flex items-center gap-3">
              <div className="w-12 h-12 rounded-full overflow-hidden border border-gold/80 bg-midnight shrink-0">
                <img
                  src={settings?.logo_url || emblemImg}
                  alt={`${settings?.store_name || 'Bite & Bliss'} emblem`}
                  className="w-full h-full object-cover scale-110"
                />
              </div>
              <div>
                <p className="font-serif text-2xl font-semibold text-gold-light leading-tight">
                  {settings?.store_name || 'Bite & Bliss'}
                </p>
                {settings?.brand_tagline && (
                  <p className="text-[11px] uppercase tracking-[0.18em] text-taupe">{settings.brand_tagline}</p>
                )}
              </div>
            </Link>

            <p className="text-sm text-cream/90 leading-relaxed max-w-sm">
              {settings?.brand_description ||
                'Single-brand luxury patisserie crafting signature cakes, pastries, cupcakes, brownies, and celebratory desserts.'}
            </p>

            <div className="space-y-1.5 text-xs text-cream/90 pt-1">
              {settings?.contact_email && (
                <p className="flex items-center gap-2">
                  <Mail className="w-3.5 h-3.5 text-gold shrink-0" aria-hidden="true" />
                  <a href={`mailto:${settings.contact_email}`} className="hover:text-gold-light">
                    {settings.contact_email}
                  </a>
                </p>
              )}
              {settings?.contact_phone && (
                <p className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 text-gold shrink-0" aria-hidden="true" />
                  <a href={`tel:${settings.contact_phone}`} className="hover:text-gold-light">
                    {settings.contact_phone}
                  </a>
                </p>
              )}
              {(settings?.business_address || settings?.city) && (
                <p className="flex items-start gap-2">
                  <MapPin className="w-3.5 h-3.5 text-gold shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    {[settings.business_address, settings.city, settings.state, settings.postal_code]
                      .filter(Boolean)
                      .join(', ')}
                  </span>
                </p>
              )}
              {settings?.fssai_number && <p className="text-taupe pt-1">FSSAI Lic. No.: {settings.fssai_number}</p>}
              {settings?.is_gst_registered && settings?.gstin && (
                <p className="text-taupe">GSTIN: {settings.gstin}</p>
              )}
            </div>

            {hasSocials && (
              <div className="flex flex-wrap gap-3 pt-2 text-xs">
                {socials.instagram && (
                  <a
                    href={socials.instagram}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded border border-gold-border hover:border-gold text-ivory hover:text-gold-light"
                  >
                    Instagram
                  </a>
                )}
                {socials.facebook && (
                  <a
                    href={socials.facebook}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded border border-gold-border hover:border-gold text-ivory hover:text-gold-light"
                  >
                    Facebook
                  </a>
                )}
                {socials.whatsapp && (
                  <a
                    href={socials.whatsapp.startsWith('http') ? socials.whatsapp : `https://wa.me/${socials.whatsapp.replace(/\D/g, '')}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded border border-gold-border hover:border-gold text-ivory hover:text-gold-light"
                  >
                    WhatsApp
                  </a>
                )}
              </div>
            )}
          </div>

          {/* Categories */}
          <div className="lg:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-light">Menu</h3>
            <ul className="space-y-2 text-sm">
              <li>
                <Link to="/shop" className="hover:text-gold-light transition-colors">
                  All Desserts
                </Link>
              </li>
              <li>
                <Link to="/collections" className="hover:text-gold-light transition-colors">
                  Collections
                </Link>
              </li>
              <li>
                <Link to="/offers" className="hover:text-gold-light transition-colors">
                  Offers &amp; Coupons
                </Link>
              </li>
              {topCategories.slice(0, 6).map((cat) => (
                <li key={cat.id}>
                  <Link to={`/category/${cat.slug}`} className="hover:text-gold-light transition-colors">
                    {cat.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Customer Care & Policies */}
          <div className="lg:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-light">Customer Care &amp; Policies</h3>
            <ul className="space-y-2 text-sm">
              <li>
                <Link to="/track-order" className="hover:text-gold-light transition-colors">
                  Track Your Order
                </Link>
              </li>
              <li>
                <Link to="/account" className="hover:text-gold-light transition-colors">
                  My Account
                </Link>
              </li>
              <li>
                <Link to="/shipping-policy" className="hover:text-gold-light transition-colors">
                  Shipping &amp; Delivery Policy
                </Link>
              </li>
              <li>
                <Link to="/refund-policy" className="hover:text-gold-light transition-colors">
                  Refund &amp; Cancellation Policy
                </Link>
              </li>
              <li>
                <Link to="/terms" className="hover:text-gold-light transition-colors">
                  Terms &amp; Conditions
                </Link>
              </li>
              <li>
                <Link to="/privacy-policy" className="hover:text-gold-light transition-colors">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/contact-us" className="hover:text-gold-light transition-colors">
                  Contact Us
                </Link>
              </li>
            </ul>
          </div>

          {/* Newsletter */}
          <div className="lg:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-light">Patisserie Notes</h3>
            <p className="text-xs text-cream/85 leading-relaxed">
              Receive seasonal menu previews, celebratory cake announcements, and special offers.
            </p>
            <form onSubmit={handleSubscribe} className="space-y-2.5" noValidate>
              <div>
                <label htmlFor="footer-newsletter-email" className="sr-only">
                  Email address for newsletter
                </label>
                <input
                  id="footer-newsletter-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full h-11 rounded-[5px] bg-charcoal border border-gold-border px-3.5 text-sm text-ivory placeholder:text-taupe focus:border-gold focus:outline-none"
                />
              </div>
              <label className="flex items-start gap-2 text-[11px] text-taupe cursor-pointer">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 accent-[#C9A45C]"
                />
                <span>
                  I agree to receive Bite &amp; Bliss updates per the{' '}
                  <Link to="/privacy-policy" className="text-gold underline">
                    Privacy Policy
                  </Link>
                  .
                </span>
              </label>
              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-[5px] bg-gold text-midnight text-xs font-semibold uppercase tracking-wider hover:bg-gold-light disabled:opacity-50 transition-colors"
              >
                {submitting ? 'Subscribing...' : 'Subscribe'}
              </button>
              {feedback.message && (
                <p
                  role={feedback.type === 'error' ? 'alert' : 'status'}
                  className={`text-xs flex items-center gap-1.5 ${
                    feedback.type === 'error' ? 'text-danger' : 'text-success'
                  }`}
                >
                  {feedback.type === 'success' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                  <span>{feedback.message}</span>
                </p>
              )}
            </form>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-gold-border/50 flex flex-wrap items-center justify-between gap-4 text-xs text-taupe">
          <p>
            © {new Date().getFullYear()} {settings?.legal_business_name || settings?.store_name || 'Bite & Bliss'}. All rights reserved.
          </p>
          <p>Midnight Gold Patisserie • Handcrafted in India</p>
        </div>
      </div>
    </footer>
  );
}
