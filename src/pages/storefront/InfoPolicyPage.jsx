import { useEffect, useState } from 'react';
import { Clock, MapPin, Store } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { fetchPublicDeliveryConfig } from '../../services/storefrontService';
import { Card, EmptyState, LoadingState } from '../../components/common/UI';
import { formatCurrency } from '../../utils/formatters';

export function InfoPolicyPage({ page }) {
  const { settings } = useStore();
  const [delivery, setDelivery] = useState({ zones: [], slots: [] });
  const [loading, setLoading] = useState(page === 'delivery');
  const symbol = settings?.currency_symbol || '₹';

  useEffect(() => {
    const titles = {
      delivery: 'Delivery & Pickup Information',
      privacy: 'Privacy Policy',
      terms: 'Terms & Conditions',
      refund: 'Refund & Cancellation Policy',
    };
    document.title = `${titles[page] || 'Information'} — ${settings?.store_name || 'Bite & Bliss'}`;

    if (page === 'delivery') {
      fetchPublicDeliveryConfig()
        .then(setDelivery)
        .catch(() => {})
        .finally(() => setLoading(false));
    }
  }, [page, settings?.store_name]);

  if (page === 'delivery') {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
        <div className="space-y-2">
          <p className="text-[11px] uppercase tracking-[0.2em] text-gold font-semibold">Fulfilment</p>
          <h1 className="font-serif text-4xl sm:text-5xl font-semibold text-ivory">Delivery &amp; Pickup Information</h1>
          <p className="text-sm text-cream">
            Bite &amp; Bliss serves verified local delivery postal codes and configured patisserie pickup windows.
          </p>
        </div>

        {loading ? (
          <LoadingState message="Loading delivery zones and slots..." />
        ) : (
          <div className="space-y-6">
            <Card title="Serviceable Delivery Zones" subtitle="Verified local PIN codes, fees, and free-delivery thresholds">
              {delivery.zones.length === 0 ? (
                <EmptyState
                  title="No delivery zones published yet"
                  description="Serviceable postal codes and delivery charges will appear once configured by Bite & Bliss."
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {delivery.zones.map((z) => (
                    <div key={z.id} className="rounded-lg bg-midnight border border-gold-border/70 p-4 space-y-1.5 text-sm">
                      <p className="font-serif text-xl text-ivory flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-gold" /> {z.zone_name} ({z.city})
                      </p>
                      <p className="text-xs text-cream">PIN Codes: {(z.postal_codes || []).join(', ') || '—'}</p>
                      <p className="text-xs text-gold-light tabular-nums">
                        Delivery Fee: {formatCurrency(z.delivery_charge, symbol)}
                        {z.free_delivery_above !== null ? ` • Free above ${formatCurrency(z.free_delivery_above, symbol)}` : ''}
                      </p>
                      {Number(z.min_order_amount) > 0 && (
                        <p className="text-xs text-taupe tabular-nums">Min Order: {formatCurrency(z.min_order_amount, symbol)}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card title="Scheduled Time Slots" subtitle="Order cut-off hours apply before each delivery window">
              {delivery.slots.length === 0 ? (
                <EmptyState title="No delivery slots configured yet" />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  {delivery.slots.map((s) => (
                    <div key={s.id} className="rounded-lg bg-midnight border border-gold-border/70 p-4 text-sm space-y-1">
                      <p className="font-medium text-ivory flex items-center gap-2">
                        <Clock className="w-4 h-4 text-gold" /> {s.slot_label}
                      </p>
                      <p className="text-xs text-cream tabular-nums">
                        {s.start_time.slice(0, 5)} – {s.end_time.slice(0, 5)}
                      </p>
                      <p className="text-xs text-taupe">Cut-off: {s.cutoff_hours_before} hours prior</p>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card title="Customer Pickup">
              {settings?.pickup_enabled ? (
                <div className="space-y-2 text-sm text-cream">
                  <p className="flex items-center gap-2 text-ivory font-medium">
                    <Store className="w-4 h-4 text-gold" /> Pickup Available
                  </p>
                  {settings.pickup_address && <p>Address: {settings.pickup_address}</p>}
                  {settings.pickup_instructions && <p className="text-xs text-taupe">{settings.pickup_instructions}</p>}
                </div>
              ) : (
                <p className="text-sm text-taupe">Customer self-pickup is not currently enabled.</p>
              )}
            </Card>
          </div>
        )}
      </div>
    );
  }

  const contentMap = {
    privacy: {
      title: 'Privacy Policy',
      sections: [
        {
          heading: 'Information We Collect',
          body: 'We collect only the account, contact, delivery address, and custom cake details necessary to prepare and deliver your Bite & Bliss orders.',
        },
        {
          heading: 'Security & Payment Data',
          body: 'Authentication is handled securely through Supabase Auth. Bite & Bliss never stores raw card numbers or sensitive banking credentials.',
        },
        {
          heading: 'Customer Controls',
          body: 'Authenticated customers can review and update their profile details and saved addresses directly within their Account dashboard.',
        },
      ],
    },
    terms: {
      title: 'Terms & Conditions',
      sections: [
        {
          heading: 'Pricing & Availability',
          body: 'All prices are displayed in INR (₹) and validated server-side at checkout against live product, variant, customization, and stock records.',
        },
        {
          heading: 'Custom & Celebration Orders',
          body: 'Custom cakes and photo cakes are subject to configured preparation lead times and order cut-off windows.',
        },
        {
          heading: 'Local Serviceability',
          body: 'Deliveries are fulfilled strictly within configured serviceable local postal codes.',
        },
      ],
    },
    refund: {
      title: 'Refund & Cancellation Policy',
      sections: [
        {
          heading: 'Order Cancellations',
          body: 'Orders in "Placed" status can be cancelled directly from your Order History before confirmation and preparation begin.',
        },
        {
          heading: 'Perishable Bakery Creations',
          body: 'Once preparation has started for freshly baked or custom cakes, please reach out to customer support using our listed contact channels for assistance.',
        },
      ],
    },
  };

  const doc = contentMap[page] || contentMap.terms;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-6">
      <h1 className="font-serif text-4xl sm:text-5xl font-semibold text-ivory">{doc.title}</h1>
      <div className="space-y-6 rounded-2xl bg-charcoal border border-gold-border/80 p-6 sm:p-8">
        {doc.sections.map((s) => (
          <section key={s.heading} className="space-y-2">
            <h2 className="font-serif text-2xl text-gold-light">{s.heading}</h2>
            <p className="text-sm text-cream leading-relaxed">{s.body}</p>
          </section>
        ))}
        {(settings?.contact_email || settings?.contact_phone) && (
          <div className="pt-4 border-t border-gold-border/60 text-xs text-taupe space-y-1">
            <p className="text-ivory font-medium">Questions? Contact Bite &amp; Bliss:</p>
            {settings.contact_email && <p>Email: {settings.contact_email}</p>}
            {settings.contact_phone && <p>Phone: {settings.contact_phone}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
