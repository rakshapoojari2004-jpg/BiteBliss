import { useEffect, useState } from 'react';
import { Clock, MapPin, Store, Truck } from 'lucide-react';
import { Card, EmptyState, LoadingState } from '../../components/common/UI';
import {
  MerchantContactNote,
  PolicyPageShell,
  PolicySection,
  useMerchantIdentity,
} from '../../components/storefront/PolicyPageShell';
import { fetchPublicDeliveryConfig } from '../../services/storefrontService';
import { formatCurrency } from '../../utils/formatters';

export function ShippingDeliveryPolicyPage() {
  const { settings, brandName, businessAddress } = useMerchantIdentity();
  const [delivery, setDelivery] = useState({ zones: [], slots: [] });
  const [loading, setLoading] = useState(true);
  const symbol = settings?.currency_symbol || '₹';

  useEffect(() => {
    document.title = `Shipping & Delivery Policy — ${brandName}`;
    window.scrollTo(0, 0);
    fetchPublicDeliveryConfig()
      .then((res) => setDelivery({ zones: res?.zones || [], slots: res?.slots || [] }))
      .catch(() => setDelivery({ zones: [], slots: [] }))
      .finally(() => setLoading(false));
  }, [brandName]);

  const deliveryEnabled = settings?.delivery_enabled !== false;
  const hasDefaultFee =
    settings?.default_delivery_charge !== undefined && settings?.default_delivery_charge !== null;
  const hasFreeAbove =
    settings?.free_delivery_above !== undefined && settings?.free_delivery_above !== null;

  return (
    <PolicyPageShell
      eyebrow="Fulfilment & Logistics"
      title="Shipping & Delivery Policy"
      subtitle={`Serviceable areas, scheduled bakery time slots, delivery charges, and patisserie pickup rules for ${brandName}.`}
    >
      <PolicySection number="1" title="Local Bakery Delivery & Fulfilment Scope">
        <p>
          Because fresh cakes, pastries, and desserts require temperature-sensitive handling, <strong>{brandName}</strong>{' '}
          fulfils orders strictly within verified local delivery zones or through configured in-store pickup rather than
          long-distance third-party courier shipping.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <div className="rounded-xl bg-midnight/80 border border-gold-border/70 p-4 space-y-1 text-xs sm:text-sm">
            <p className="font-medium text-ivory flex items-center gap-2">
              <Truck className="w-4 h-4 text-gold" aria-hidden="true" />
              Home Delivery Status
            </p>
            <p className="text-cream">
              {deliveryEnabled ? 'Active for serviceable local PIN codes' : 'Currently paused — check self-pickup or contact support'}
            </p>
            <p className="text-taupe tabular-nums">
              Default Delivery Fee:{' '}
              {hasDefaultFee ? formatCurrency(settings.default_delivery_charge, symbol) : '[Configured by zone / Admin Settings]'}
            </p>
            <p className="text-taupe tabular-nums">
              Free Delivery Threshold:{' '}
              {hasFreeAbove ? `Orders above ${formatCurrency(settings.free_delivery_above, symbol)}` : '[Threshold Placeholder — Update in Admin Settings]'}
            </p>
          </div>

          <div className="rounded-xl bg-midnight/80 border border-gold-border/70 p-4 space-y-1 text-xs sm:text-sm">
            <p className="font-medium text-ivory flex items-center gap-2">
              <Store className="w-4 h-4 text-gold" aria-hidden="true" />
              Store Self-Pickup
            </p>
            <p className="text-cream">
              {settings?.pickup_enabled ? 'Self-pickup enabled at patisserie' : 'Pickup availability: [Configure in Admin Settings]'}
            </p>
            <p className="text-taupe">
              Pickup Location: {settings?.pickup_address || businessAddress}
            </p>
            {settings?.pickup_instructions && (
              <p className="text-taupe">Instructions: {settings.pickup_instructions}</p>
            )}
          </div>
        </div>
      </PolicySection>

      <PolicySection number="2" title="Serviceable Delivery Zones & Charges">
        <p>
          Delivery availability and charges are validated at checkout based on your delivery PIN code and configured
          delivery zone rates (including applicable free-delivery thresholds and minimum order rules).
        </p>
        {loading ? (
          <LoadingState message="Loading live delivery zones and slots..." />
        ) : (
          <div className="space-y-5 pt-2">
            <Card
              title="Configured Delivery Zones"
              subtitle="Live postal codes, fees, and thresholds published by Bite & Bliss"
            >
              {delivery.zones.length === 0 ? (
                <EmptyState
                  title="No delivery zones published yet"
                  description="Serviceable cities/PIN codes placeholder: [List Serviceable Cities & PIN Codes in Admin -> Delivery]."
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {delivery.zones.map((z) => (
                    <div
                      key={z.id}
                      className="rounded-lg bg-midnight border border-gold-border/70 p-4 space-y-1.5 text-sm"
                    >
                      <p className="font-serif text-xl text-ivory flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-gold shrink-0" aria-hidden="true" />
                        <span>
                          {z.zone_name} ({z.city})
                        </span>
                      </p>
                      <p className="text-xs text-cream">PIN Codes: {(z.postal_codes || []).join(', ') || '—'}</p>
                      <p className="text-xs text-gold-light tabular-nums">
                        Delivery Fee: {formatCurrency(z.delivery_charge, symbol)}
                        {z.free_delivery_above !== null
                          ? ` • Free above ${formatCurrency(z.free_delivery_above, symbol)}`
                          : ''}
                      </p>
                      {Number(z.min_order_amount) > 0 && (
                        <p className="text-xs text-taupe tabular-nums">
                          Minimum Order: {formatCurrency(z.min_order_amount, symbol)}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card
              title="Scheduled Delivery Time Slots"
              subtitle={`Default order cut-off lead time: ${settings?.default_cutoff_hours ?? '[X]'} hours prior to slot`}
            >
              {delivery.slots.length === 0 ? (
                <EmptyState
                  title="No delivery time slots published yet"
                  description="Operating slot placeholder: [Standard Delivery Hours & Same-Day Cut-Off Window]."
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  {delivery.slots.map((s) => (
                    <div
                      key={s.id}
                      className="rounded-lg bg-midnight border border-gold-border/70 p-4 text-sm space-y-1"
                    >
                      <p className="font-medium text-ivory flex items-center gap-2">
                        <Clock className="w-4 h-4 text-gold shrink-0" aria-hidden="true" />
                        <span>{s.slot_label}</span>
                      </p>
                      <p className="text-xs text-cream tabular-nums">
                        {String(s.start_time || '').slice(0, 5)} – {String(s.end_time || '').slice(0, 5)}
                      </p>
                      <p className="text-xs text-taupe">Cut-off: {s.cutoff_hours_before} hours prior</p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        )}
      </PolicySection>

      <PolicySection number="3" title="Preparation Lead Times, Delays & Recipient Availability">
        <ul className="list-disc pl-5 space-y-2 text-cream">
          <li>
            <strong>Preparation &amp; Custom Cakes:</strong> Each cake category displays a preparation lead time (`prep_time_hours`).
            Custom cakes, multi-tier cakes, and photo cakes require additional preparation notice:{' '}
            <span className="text-gold-light">[Custom Cake Minimum Lead Time Placeholder]</span>.
          </li>
          <li>
            <strong>Delivery Window Flexibility:</strong> While we dispatch orders within your chosen slot, actual
            arrival may vary due to{' '}
            <span className="text-gold-light">[Estimated Window / Traffic &amp; Weather Disclaimer]</span>.
          </li>
          <li>
            <strong>Recipient Unavailability or Incorrect Address:</strong> If the recipient is unreachable at the
            destination or the address/PIN code is inaccurate,{' '}
            <span className="text-gold-light">[Wait Time, Re-delivery Fee, or Perishable Return Policy Placeholder]</span>.
          </li>
          <li>
            <strong>Inspection at Handover:</strong> Please check the cake box seal and outer condition at handover and
            notify support promptly if transit damage occurred.
          </li>
        </ul>
      </PolicySection>

      <MerchantContactNote />
    </PolicyPageShell>
  );
}
