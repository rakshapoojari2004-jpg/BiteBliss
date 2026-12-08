import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Copy, Mail, MapPin, Phone, Send, Shield, CheckCircle2 } from 'lucide-react';
import { Button, Card } from '../../components/common/UI';
import {
  PolicyPageShell,
  PolicySection,
  useMerchantIdentity,
} from '../../components/storefront/PolicyPageShell';

export function ContactUsPage() {
  const {
    brandName,
    legalName,
    contactEmail,
    hasRealEmail,
    contactPhone,
    hasRealPhone,
    businessAddress,
    fssaiNumber,
    gstDisplay,
  } = useMerchantIdentity();

  const [form, setForm] = useState({
    name: '',
    email: '',
    orderNumber: '',
    topic: 'Order Support',
    message: '',
  });
  const [statusNote, setStatusNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    document.title = `Contact Us — ${brandName}`;
    window.scrollTo(0, 0);
  }, [brandName]);

  const buildFormattedMessage = () =>
    [
      `Customer Name: ${form.name.trim()}`,
      `Customer Email: ${form.email.trim()}`,
      `Order Number: ${form.orderNumber.trim() || 'N/A'}`,
      `Topic: ${form.topic}`,
      '',
      form.message.trim(),
    ].join('\n');

  const handleOpenEmailClient = (e) => {
    e.preventDefault();
    setError('');
    setStatusNote('');
    if (!form.name.trim() || !form.email.trim() || !form.message.trim()) {
      setError('Please enter your name, email address, and message first.');
      return;
    }
    const bodyText = buildFormattedMessage();
    if (hasRealEmail) {
      const subject = encodeURIComponent(`[${brandName}] ${form.topic}${form.orderNumber ? ` (${form.orderNumber.trim()})` : ''}`);
      const body = encodeURIComponent(bodyText);
      window.location.href = `mailto:${contactEmail}?subject=${subject}&body=${body}`;
      setStatusNote(`Opened your email client addressed to ${contactEmail}.`);
      return;
    }
    setError('Support email address is not configured yet in Admin Settings. Please copy your message below once contact details are published.');
  };

  const handleCopyMessage = async () => {
    setError('');
    setStatusNote('');
    if (!form.name.trim() || !form.email.trim() || !form.message.trim()) {
      setError('Please fill in your name, email address, and message before copying.');
      return;
    }
    try {
      await navigator.clipboard.writeText(buildFormattedMessage());
      setStatusNote('Formatted inquiry copied to clipboard.');
    } catch {
      setError('Unable to access clipboard automatically. Please select and copy your message text manually.');
    }
  };

  return (
    <PolicyPageShell
      eyebrow="Customer Support & Merchant Details"
      title="Contact Us"
      subtitle={`Official customer care channels, legal entity particulars, and order assistance for ${brandName}.`}
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Official Support & Registered Merchant Details */}
        <div className="lg:col-span-5 space-y-6">
          <Card title="Customer Support Channels" subtitle="Use your Order Number for faster order assistance">
            <div className="space-y-4 text-sm">
              <div className="flex items-start gap-3">
                <Mail className="w-4 h-4 text-gold mt-1 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-xs uppercase tracking-wider text-taupe">Support Email</p>
                  {hasRealEmail ? (
                    <a href={`mailto:${contactEmail}`} className="text-gold-light hover:underline break-all">
                      {contactEmail}
                    </a>
                  ) : (
                    <p className="text-gold-light">{contactEmail}</p>
                  )}
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Phone className="w-4 h-4 text-gold mt-1 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-xs uppercase tracking-wider text-taupe">Phone / Order Helpline</p>
                  {hasRealPhone ? (
                    <a href={`tel:${contactPhone}`} className="text-gold-light hover:underline">
                      {contactPhone}
                    </a>
                  ) : (
                    <p className="text-gold-light">{contactPhone}</p>
                  )}
                </div>
              </div>

              <div className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-gold mt-1 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-xs uppercase tracking-wider text-taupe">Patisserie &amp; Registered Address</p>
                  <p className="text-cream leading-relaxed">{businessAddress}</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Clock className="w-4 h-4 text-gold mt-1 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-xs uppercase tracking-wider text-taupe">Support Hours</p>
                  <p className="text-gold-light">[Customer Support Days &amp; Hours — e.g., Daily, HH:MM AM – HH:MM PM IST]</p>
                </div>
              </div>

              <div className="flex items-start gap-3 pt-2 border-t border-gold-border/60">
                <Shield className="w-4 h-4 text-gold mt-1 shrink-0" aria-hidden="true" />
                <div className="text-xs space-y-1 text-taupe">
                  <p>
                    <span className="text-cream font-medium">Legal Entity:</span> {legalName}
                  </p>
                  <p>
                    <span className="text-cream font-medium">FSSAI Lic. No.:</span> {fssaiNumber}
                  </p>
                  <p>
                    <span className="text-cream font-medium">Tax / GSTIN:</span> {gstDisplay}
                  </p>
                </div>
              </div>
            </div>
          </Card>

          <Card title="Quick Self-Service" subtitle="Instant links for existing orders & policies">
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link to="/track-order" className="text-gold-light hover:underline">
                  &rarr; Track Your Order Status
                </Link>
              </li>
              <li>
                <Link to="/account/orders" className="text-gold-light hover:underline">
                  &rarr; View Orders, Invoices &amp; Cancellations
                </Link>
              </li>
              <li>
                <Link to="/refund-policy" className="text-gold-light hover:underline">
                  &rarr; Review Refund &amp; Cancellation Policy
                </Link>
              </li>
              <li>
                <Link to="/shipping-policy" className="text-gold-light hover:underline">
                  &rarr; Check Delivery Zones &amp; Time Slots
                </Link>
              </li>
            </ul>
          </Card>
        </div>

        {/* Structured Support Message Builder */}
        <div className="lg:col-span-7">
          <Card
            title="Prepare a Support Inquiry"
            subtitle="Format your order details cleanly for email support"
          >
            <form onSubmit={handleOpenEmailClient} className="space-y-4" noValidate>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="contact-name" className="block text-xs font-medium text-cream mb-1.5">
                    Full Name <span className="text-danger">*</span>
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="Your full name"
                    className="w-full h-11 rounded-[5px] bg-midnight border border-gold-border px-3.5 text-sm text-ivory placeholder:text-taupe focus:border-gold focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="contact-email" className="block text-xs font-medium text-cream mb-1.5">
                    Email Address <span className="text-danger">*</span>
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="you@example.com"
                    className="w-full h-11 rounded-[5px] bg-midnight border border-gold-border px-3.5 text-sm text-ivory placeholder:text-taupe focus:border-gold focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="contact-order" className="block text-xs font-medium text-cream mb-1.5">
                    Order Number (Optional)
                  </label>
                  <input
                    id="contact-order"
                    type="text"
                    value={form.orderNumber}
                    onChange={(e) => setForm((f) => ({ ...f, orderNumber: e.target.value }))}
                    placeholder="e.g., BB-2026-0001"
                    className="w-full h-11 rounded-[5px] bg-midnight border border-gold-border px-3.5 text-sm text-ivory placeholder:text-taupe focus:border-gold focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="contact-topic" className="block text-xs font-medium text-cream mb-1.5">
                    Inquiry Topic
                  </label>
                  <select
                    id="contact-topic"
                    value={form.topic}
                    onChange={(e) => setForm((f) => ({ ...f, topic: e.target.value }))}
                    className="w-full h-11 rounded-[5px] bg-midnight border border-gold-border px-3.5 text-sm text-ivory focus:border-gold focus:outline-none"
                  >
                    <option value="Order Support">Order Support &amp; Status</option>
                    <option value="Custom Cake Inquiry">Custom Cake Inquiry</option>
                    <option value="Cancellation or Refund">Cancellation or Refund</option>
                    <option value="Payment or Invoice Help">Payment or Invoice Help</option>
                    <option value="Delivery Issue">Delivery Issue</option>
                    <option value="Privacy & Data Request">Privacy &amp; Data Request</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="contact-message" className="block text-xs font-medium text-cream mb-1.5">
                  Message <span className="text-danger">*</span>
                </label>
                <textarea
                  id="contact-message"
                  rows={5}
                  value={form.message}
                  onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
                  placeholder="Share your cake customization question, delivery slot details, or payment/order reference..."
                  className="w-full rounded-[5px] bg-midnight border border-gold-border p-3.5 text-sm text-ivory placeholder:text-taupe focus:border-gold focus:outline-none"
                />
              </div>

              {error && (
                <p role="alert" className="text-xs text-danger">
                  {error}
                </p>
              )}
              {statusNote && (
                <p role="status" className="text-xs text-success flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{statusNote}</span>
                </p>
              )}

              <div className="flex flex-wrap gap-3 pt-1">
                <Button type="submit" variant="primary">
                  <Send className="w-4 h-4" aria-hidden="true" />
                  Open Email App
                </Button>
                <Button type="button" variant="secondary" onClick={handleCopyMessage}>
                  <Copy className="w-4 h-4" aria-hidden="true" />
                  Copy Formatted Inquiry
                </Button>
              </div>
              <p className="text-[11px] text-taupe leading-relaxed">
                This helper opens your device&apos;s email application with our official support address (once configured
                in Admin Settings) or copies a formatted inquiry for immediate submission.
              </p>
            </form>
          </Card>
        </div>
      </div>

      <PolicySection title="Custom Celebration Orders & Bulk Enquiries">
        <p>
          Planning wedding dessert tables, corporate gift hampers, or bespoke multi-tier cakes? Include your event date,
          preferred flavour profile, approximate guest count, and delivery PIN code in your inquiry. Lead-time and pricing
          confirmations are provided directly by the patisserie team prior to order confirmation.
        </p>
      </PolicySection>
    </PolicyPageShell>
  );
}
