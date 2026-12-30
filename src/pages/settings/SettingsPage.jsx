import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { fetchBusinessSettings, fetchTaxConfigurations, updateBusinessSettings } from '../../services/operationsService';
import { deleteBucketImage, uploadBucketImage } from '../../services/storageService';
import { Button, Card, ErrorBanner, LoadingState, StatusBadge } from '../../components/common/UI';
import { FormField, ImageUploadButton, Input, Select, Textarea, Toggle } from '../../components/forms/FormControls';
import { getErrorMessage } from '../../utils/formatters';

export function SettingsPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('settings.manage');
  const toast = useToast();

  const [settingsId, setSettingsId] = useState(null);
  const [form, setForm] = useState(null);
  const [taxConfigs, setTaxConfigs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [phase4SqlMissing, setPhase4SqlMissing] = useState(false);

  const webhookEndpointUrl = import.meta.env.VITE_SUPABASE_URL
    ? `${String(import.meta.env.VITE_SUPABASE_URL).replace(/\/+$/, '')}/functions/v1/razorpay-webhook`
    : 'Configure VITE_SUPABASE_URL to generate webhook URL';

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [data, taxes] = await Promise.all([
        fetchBusinessSettings(),
        fetchTaxConfigurations().catch(() => []),
      ]);
      setTaxConfigs(taxes);
      setSettingsId(data.id);
      setPhase4SqlMissing(!Object.prototype.hasOwnProperty.call(data || {}, 'razorpay_enabled'));
      const rzpMethods = data.razorpay_methods_json || { upi: true, card: true, netbanking: true, wallet: false };
      setForm({
        store_name: data.store_name || 'Bite & Bliss',
        brand_tagline: data.brand_tagline || '',
        brand_description: data.brand_description || '',
        logo_url: data.logo_url || '',
        logo_storage_path: data.logo_storage_path || '',
        contact_email: data.contact_email || '',
        contact_phone: data.contact_phone || '',
        business_address: data.business_address || '',
        city: data.city || '',
        state: data.state || '',
        registered_state: data.registered_state || data.state || '',
        postal_code: data.postal_code || '',
        country: data.country || 'India',
        currency_code: data.currency_code || 'INR',
        currency_symbol: data.currency_symbol || '₹',
        timezone: data.timezone || 'Asia/Kolkata',
        store_status: data.store_status || 'open',
        seo_title: data.seo_title || '',
        seo_description: data.seo_description || '',
        instagram: data.social_links?.instagram || '',
        facebook: data.social_links?.facebook || '',
        whatsapp: data.social_links?.whatsapp || '',
        is_gst_registered: Boolean(data.is_gst_registered),
        gstin: data.gstin || '',
        legal_business_name: data.legal_business_name || '',
        fssai_number: data.fssai_number || '',
        delivery_enabled: data.delivery_enabled !== false,
        default_delivery_charge: data.default_delivery_charge ?? 0,
        free_delivery_threshold: data.free_delivery_threshold ?? '',
        shipping_taxable: Boolean(data.shipping_taxable),
        shipping_tax_configuration_id: data.shipping_tax_configuration_id || '',
        pickup_enabled: Boolean(data.pickup_enabled),
        pickup_address: data.pickup_address || '',
        pickup_instructions: data.pickup_instructions || '',
        default_cutoff_hours: data.default_cutoff_hours ?? 2,
        coupons_stackable: Boolean(data.coupons_stackable),
        cod_enabled: data.cod_enabled !== false,
        razorpay_enabled: data.razorpay_enabled !== false,
        razorpay_mode: data.razorpay_mode || 'live',
        razorpay_key_id: data.razorpay_key_id || '',
        rzp_upi: rzpMethods.upi !== false,
        rzp_card: rzpMethods.card !== false,
        rzp_netbanking: rzpMethods.netbanking !== false,
        rzp_wallet: Boolean(rzpMethods.wallet),
        invoice_enabled: data.invoice_enabled !== false,
        invoice_prefix: data.invoice_prefix || 'BB-INV',
        invoice_auto_generate_on_paid: data.invoice_auto_generate_on_paid !== false,
        invoice_terms: data.invoice_terms || '',
        email_notifications_enabled: Boolean(data.email_notifications_enabled),
        email_sender_name: data.email_sender_name || '',
        email_sender_address: data.email_sender_address || '',
      });
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load business settings.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleLogoUpload = async (file) => {
    setUploading(true);
    try {
      const res = await uploadBucketImage({ bucket: 'brand-assets', folder: 'logo', file });
      if (form.logo_storage_path) {
        deleteBucketImage({ bucket: 'brand-assets', storagePath: form.logo_storage_path }).catch(() => {});
      }
      setForm((f) => ({ ...f, logo_url: res.image_url, logo_storage_path: res.storage_path }));
      toast.success('Brand logo uploaded.');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.store_name.trim()) {
      toast.error('Store name is required.');
      return;
    }
    if (form.is_gst_registered && !form.gstin.trim()) {
      toast.error('Enter your confirmed GSTIN or disable GST registered toggle.');
      return;
    }
    const cleanKeyId = form.razorpay_key_id.trim();
    if (cleanKeyId && !cleanKeyId.startsWith('rzp_live_') && !cleanKeyId.startsWith('rzp_test_')) {
      toast.error('Razorpay Key ID must start with rzp_live_ or rzp_test_.');
      return;
    }
    if (cleanKeyId && form.razorpay_mode === 'live' && cleanKeyId.startsWith('rzp_test_')) {
      toast.error('Live mode cannot use a test key (rzp_test_*). Enter your rzp_live_* Key ID or switch mode to Test.');
      return;
    }
    if (cleanKeyId && form.razorpay_mode === 'test' && cleanKeyId.startsWith('rzp_live_')) {
      toast.error('Test mode cannot use a live key (rzp_live_*). Switch Razorpay Environment to Live Mode.');
      return;
    }
    setSaving(true);
    try {
      const saved = await updateBusinessSettings(settingsId, {
        store_name: form.store_name.trim(),
        brand_tagline: form.brand_tagline.trim() || null,
        brand_description: form.brand_description.trim() || null,
        logo_url: form.logo_url || null,
        logo_storage_path: form.logo_storage_path || null,
        contact_email: form.contact_email.trim() || null,
        contact_phone: form.contact_phone.trim() || null,
        business_address: form.business_address.trim() || null,
        city: form.city.trim() || null,
        state: form.state.trim() || null,
        registered_state: form.registered_state.trim() || null,
        postal_code: form.postal_code.trim() || null,
        country: form.country.trim() || 'India',
        currency_code: form.currency_code.trim() || 'INR',
        currency_symbol: form.currency_symbol.trim() || '₹',
        timezone: form.timezone.trim() || 'Asia/Kolkata',
        store_status: form.store_status,
        seo_title: form.seo_title.trim() || null,
        seo_description: form.seo_description.trim() || null,
        social_links: {
          instagram: form.instagram.trim() || null,
          facebook: form.facebook.trim() || null,
          whatsapp: form.whatsapp.trim() || null,
        },
        is_gst_registered: Boolean(form.is_gst_registered),
        gstin: form.is_gst_registered ? form.gstin.trim().toUpperCase() : null,
        legal_business_name: form.legal_business_name.trim() || null,
        fssai_number: form.fssai_number.trim() || null,
        delivery_enabled: Boolean(form.delivery_enabled),
        default_delivery_charge: Math.max(0, Number(form.default_delivery_charge || 0)),
        free_delivery_threshold:
          form.free_delivery_threshold !== '' ? Math.max(0, Number(form.free_delivery_threshold)) : null,
        shipping_taxable: Boolean(form.shipping_taxable),
        shipping_tax_configuration_id: form.shipping_tax_configuration_id || null,
        pickup_enabled: Boolean(form.pickup_enabled),
        pickup_address: form.pickup_address.trim() || null,
        pickup_instructions: form.pickup_instructions.trim() || null,
        default_cutoff_hours: Number(form.default_cutoff_hours || 0),
        coupons_stackable: Boolean(form.coupons_stackable),
        cod_enabled: Boolean(form.cod_enabled),
        razorpay_enabled: Boolean(form.razorpay_enabled),
        razorpay_mode: form.razorpay_mode === 'test' ? 'test' : 'live',
        razorpay_key_id: form.razorpay_key_id.trim() || null,
        razorpay_methods_json: {
          upi: Boolean(form.rzp_upi),
          card: Boolean(form.rzp_card),
          netbanking: Boolean(form.rzp_netbanking),
          wallet: Boolean(form.rzp_wallet),
        },
        invoice_enabled: Boolean(form.invoice_enabled),
        invoice_prefix: form.invoice_prefix.trim().toUpperCase() || 'BB-INV',
        invoice_auto_generate_on_paid: Boolean(form.invoice_auto_generate_on_paid),
        invoice_terms: form.invoice_terms.trim() || null,
        email_notifications_enabled: Boolean(form.email_notifications_enabled),
        email_sender_name: form.email_sender_name.trim() || null,
        email_sender_address: form.email_sender_address.trim() || null,
      });
      toast.success(
        saved?.phase4Pending
          ? 'Core business settings saved. Run database_phase4_migration.sql in Supabase to save Phase 4 payment/invoice/shipping fields.'
          : 'Business, payment, shipping, and invoice settings saved.'
      );
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;
  if (!form) return null;

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <Card title="Brand Profile (Single-Brand Store)" subtitle="Identity, logo, and public website metadata">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <FormField label="Store / Brand Name" htmlFor="st-name" required>
            <Input id="st-name" value={form.store_name} onChange={(e) => setForm((f) => ({ ...f, store_name: e.target.value }))} disabled={!canManage} />
          </FormField>
          <FormField label="Tagline" htmlFor="st-tag">
            <Input id="st-tag" value={form.brand_tagline} onChange={(e) => setForm((f) => ({ ...f, brand_tagline: e.target.value }))} disabled={!canManage} />
          </FormField>
          <FormField label="Store Status" htmlFor="st-status">
            <Select id="st-status" value={form.store_status} onChange={(e) => setForm((f) => ({ ...f, store_status: e.target.value }))} disabled={!canManage}>
              <option value="open">Open</option>
              <option value="maintenance">Maintenance</option>
              <option value="closed">Temporarily Closed</option>
            </Select>
          </FormField>
          <FormField label="Brand Logo (brand-assets bucket)">
            <div className="flex items-center gap-3">
              {form.logo_url && <img src={form.logo_url} alt="Uploaded brand logo" className="w-12 h-12 rounded-full object-cover border border-gold" />}
              {canManage && <ImageUploadButton onFileSelect={handleLogoUpload} loading={uploading} label="Upload Brand Logo" accept="image/jpeg,image/png,image/webp,image/svg+xml" />}
            </div>
          </FormField>
        </div>
        <div className="mt-4">
          <FormField label="Brand Description" htmlFor="st-desc">
            <Textarea id="st-desc" rows={2} value={form.brand_description} onChange={(e) => setForm((f) => ({ ...f, brand_description: e.target.value }))} disabled={!canManage} />
          </FormField>
        </div>
      </Card>

      <Card title="Contact, Location & Regional Defaults">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <FormField label="Contact Email" htmlFor="st-email">
            <Input id="st-email" type="email" value={form.contact_email} onChange={(e) => setForm((f) => ({ ...f, contact_email: e.target.value }))} disabled={!canManage} />
          </FormField>
          <FormField label="Contact Phone" htmlFor="st-phone">
            <Input id="st-phone" value={form.contact_phone} onChange={(e) => setForm((f) => ({ ...f, contact_phone: e.target.value }))} disabled={!canManage} />
          </FormField>
          <FormField label="Currency / Timezone" htmlFor="st-curr">
            <div className="grid grid-cols-2 gap-2">
              <Input id="st-curr" value={form.currency_code} onChange={(e) => setForm((f) => ({ ...f, currency_code: e.target.value }))} disabled={!canManage} />
              <Input value={form.timezone} onChange={(e) => setForm((f) => ({ ...f, timezone: e.target.value }))} disabled={!canManage} />
            </div>
          </FormField>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mt-4">
          <FormField label="City" htmlFor="st-city">
            <Input id="st-city" value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} disabled={!canManage} />
          </FormField>
          <FormField label="State" htmlFor="st-state">
            <Input id="st-state" value={form.state} onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))} disabled={!canManage} />
          </FormField>
          <FormField label="Postal Code" htmlFor="st-pin">
            <Input id="st-pin" value={form.postal_code} onChange={(e) => setForm((f) => ({ ...f, postal_code: e.target.value }))} disabled={!canManage} />
          </FormField>
          <FormField label="Country" htmlFor="st-country">
            <Input id="st-country" value={form.country} onChange={(e) => setForm((f) => ({ ...f, country: e.target.value }))} disabled={!canManage} />
          </FormField>
        </div>
        <div className="mt-4">
          <FormField label="Bakery Address" htmlFor="st-addr">
            <Textarea id="st-addr" rows={2} value={form.business_address} onChange={(e) => setForm((f) => ({ ...f, business_address: e.target.value }))} disabled={!canManage} />
          </FormField>
        </div>
      </Card>

      <Card title="Legal, GST & FSSAI Details" subtitle="Only populate after official business registration confirmation">
        <div className="space-y-4">
          <Toggle
            id="st-gst"
            label="Business is GST Registered"
            description="Keep disabled until GST registration status and GSTIN are confirmed."
            checked={form.is_gst_registered}
            onChange={(v) => setForm((f) => ({ ...f, is_gst_registered: v }))}
            disabled={!canManage}
          />
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <FormField label="Legal Business Name" htmlFor="st-legal">
              <Input id="st-legal" value={form.legal_business_name} onChange={(e) => setForm((f) => ({ ...f, legal_business_name: e.target.value }))} disabled={!canManage} />
            </FormField>
            <FormField label="GSTIN (Only if registered)" htmlFor="st-gstin">
              <Input id="st-gstin" value={form.gstin} onChange={(e) => setForm((f) => ({ ...f, gstin: e.target.value.toUpperCase() }))} disabled={!canManage || !form.is_gst_registered} />
            </FormField>
            <FormField label="Registered State (Place of Supply)" htmlFor="st-reg-state">
              <Input id="st-reg-state" value={form.registered_state} onChange={(e) => setForm((f) => ({ ...f, registered_state: e.target.value }))} disabled={!canManage} placeholder="e.g., Karnataka" />
            </FormField>
            <FormField label="FSSAI Licence Number" htmlFor="st-fssai">
              <Input id="st-fssai" value={form.fssai_number} onChange={(e) => setForm((f) => ({ ...f, fssai_number: e.target.value }))} disabled={!canManage} />
            </FormField>
          </div>
        </div>
      </Card>

      <Card
        title="Razorpay & Payment Gateway Settings"
        subtitle="API secrets live in Supabase Edge Function Secrets — never exposed to the browser"
        action={
          <StatusBadge tone={form.razorpay_mode === 'live' ? 'success' : 'gold'}>
            Razorpay Mode: {form.razorpay_mode === 'live' ? 'LIVE' : 'TEST'}
          </StatusBadge>
        }
      >
        <div className="space-y-4">
          {phase4SqlMissing && (
            <div role="status" className="rounded-xl bg-midnight border border-warning/40 p-3.5 text-xs text-cream space-y-1">
              <p className="font-semibold text-warning">
                Supabase Phase 4 Migration Not Run Yet — Razorpay Settings Cannot Persist
              </p>
              <p className="text-cream/90 leading-relaxed">
                Run <code className="text-gold-light">database_phase2_migration.sql</code>,{' '}
                <code className="text-gold-light">database_phase3_migration.sql</code>, and{' '}
                <code className="text-gold-light">database_phase4_migration.sql</code> in Supabase SQL Editor and
                deploy the Edge Functions before saving Razorpay settings below.
              </p>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Toggle
              id="st-cod"
              label="Enable Cash on Delivery (COD)"
              description="Tracks COD orders separately from online Razorpay transactions."
              checked={form.cod_enabled}
              onChange={(v) => setForm((f) => ({ ...f, cod_enabled: v }))}
              disabled={!canManage}
            />
            <Toggle
              id="st-rzp-en"
              label="Enable Razorpay Online Payment"
              description="Processes online checkout securely through Razorpay (UPI, Cards, Netbanking)."
              checked={form.razorpay_enabled}
              onChange={(v) => setForm((f) => ({ ...f, razorpay_enabled: v }))}
              disabled={!canManage}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <FormField label="Razorpay Environment" htmlFor="st-rzp-mode" hint="Match your Supabase RAZORPAY_KEY_ID secret">
              <Select
                id="st-rzp-mode"
                value={form.razorpay_mode}
                onChange={(e) => setForm((f) => ({ ...f, razorpay_mode: e.target.value }))}
                disabled={!canManage}
              >
                <option value="live">Live Mode (Real Payments — rzp_live_*)</option>
                <option value="test">Test Mode (Sandbox — rzp_test_*)</option>
              </Select>
            </FormField>
            <FormField label="Public Key ID (Optional Display)" htmlFor="st-rzp-key">
              <Input
                id="st-rzp-key"
                value={form.razorpay_key_id}
                onChange={(e) => setForm((f) => ({ ...f, razorpay_key_id: e.target.value }))}
                disabled={!canManage}
                placeholder={form.razorpay_mode === 'live' ? 'rzp_live_...' : 'rzp_test_...'}
              />
            </FormField>
            <FormField label="Server Secrets Status" hint="Configured via Supabase Secrets CLI / Dashboard">
              <Input value="Key Secret & Webhook Secret (Server-Only ••••••)" disabled />
            </FormField>
          </div>

          <div className="rounded-lg bg-midnight border border-gold-border/70 p-3.5 text-xs space-y-1.5">
            <p className="text-gold-light font-semibold">Razorpay Webhook Endpoint URL</p>
            <p className="font-mono text-ivory break-all">{webhookEndpointUrl}</p>
            <p className="text-taupe">
              Subscribe to <code className="text-cream">payment.captured</code>, <code className="text-cream">order.paid</code>,{' '}
              <code className="text-cream">payment.failed</code>, <code className="text-cream">refund.created</code>, and{' '}
              <code className="text-cream">refund.processed</code> in your Razorpay Dashboard.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            <Toggle id="rzp-upi" label="UPI / GPay / PhonePe" checked={form.rzp_upi} onChange={(v) => setForm((f) => ({ ...f, rzp_upi: v }))} disabled={!canManage} />
            <Toggle id="rzp-card" label="Debit / Credit Cards" checked={form.rzp_card} onChange={(v) => setForm((f) => ({ ...f, rzp_card: v }))} disabled={!canManage} />
            <Toggle id="rzp-nb" label="Net Banking" checked={form.rzp_netbanking} onChange={(v) => setForm((f) => ({ ...f, rzp_netbanking: v }))} disabled={!canManage} />
            <Toggle id="rzp-wal" label="Wallets" checked={form.rzp_wallet} onChange={(v) => setForm((f) => ({ ...f, rzp_wallet: v }))} disabled={!canManage} />
          </div>
        </div>
      </Card>

      <Card title="Shipping, Delivery & Pickup Configuration">
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Toggle
              id="st-deliv-en"
              label="Enable Local Delivery"
              checked={form.delivery_enabled}
              onChange={(v) => setForm((f) => ({ ...f, delivery_enabled: v }))}
              disabled={!canManage}
            />
            <Toggle
              id="st-pickup"
              label="Enable Customer Pickup"
              checked={form.pickup_enabled}
              onChange={(v) => setForm((f) => ({ ...f, pickup_enabled: v }))}
              disabled={!canManage}
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <FormField label="Default Delivery Charge (₹)" htmlFor="st-def-deliv" hint="Fallback when no PIN zone applies">
              <Input id="st-def-deliv" type="number" min="0" step="0.01" value={form.default_delivery_charge} onChange={(e) => setForm((f) => ({ ...f, default_delivery_charge: e.target.value }))} disabled={!canManage} />
            </FormField>
            <FormField label="Free Delivery Above (₹)" htmlFor="st-free-deliv">
              <Input id="st-free-deliv" type="number" min="0" step="0.01" value={form.free_delivery_threshold} onChange={(e) => setForm((f) => ({ ...f, free_delivery_threshold: e.target.value }))} disabled={!canManage} placeholder="Optional" />
            </FormField>
            <FormField label="Apply Tax to Shipping?" htmlFor="st-ship-tax">
              <Toggle id="st-ship-tax" label="Tax Shipping Charge" checked={form.shipping_taxable} onChange={(v) => setForm((f) => ({ ...f, shipping_taxable: v }))} disabled={!canManage} />
            </FormField>
            <FormField label="Shipping Tax Rule" htmlFor="st-ship-tax-cfg">
              <Select id="st-ship-tax-cfg" value={form.shipping_tax_configuration_id} onChange={(e) => setForm((f) => ({ ...f, shipping_tax_configuration_id: e.target.value }))} disabled={!canManage || !form.shipping_taxable}>
                <option value="">None</option>
                {taxConfigs.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField label="Pickup Address" htmlFor="st-paddr">
              <Textarea id="st-paddr" rows={2} value={form.pickup_address} onChange={(e) => setForm((f) => ({ ...f, pickup_address: e.target.value }))} disabled={!canManage} />
            </FormField>
            <FormField label="Pickup Instructions" htmlFor="st-pinst">
              <Textarea id="st-pinst" rows={2} value={form.pickup_instructions} onChange={(e) => setForm((f) => ({ ...f, pickup_instructions: e.target.value }))} disabled={!canManage} />
            </FormField>
            <FormField label="Default Order Cut-off (Hours)" htmlFor="st-cut">
              <Input id="st-cut" type="number" min="0" value={form.default_cutoff_hours} onChange={(e) => setForm((f) => ({ ...f, default_cutoff_hours: e.target.value }))} disabled={!canManage} />
            </FormField>
            <FormField label="SEO Title" htmlFor="st-seo-title">
              <Input id="st-seo-title" value={form.seo_title} onChange={(e) => setForm((f) => ({ ...f, seo_title: e.target.value }))} disabled={!canManage} />
            </FormField>
          </div>
        </div>
      </Card>

      <Card title="Invoices, Notifications & Social Channels">
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Toggle id="st-inv-en" label="Enable Invoices & Receipts" checked={form.invoice_enabled} onChange={(v) => setForm((f) => ({ ...f, invoice_enabled: v }))} disabled={!canManage} />
            <Toggle id="st-inv-auto" label="Auto-Issue on Verified Payment" checked={form.invoice_auto_generate_on_paid} onChange={(v) => setForm((f) => ({ ...f, invoice_auto_generate_on_paid: v }))} disabled={!canManage} />
            <FormField label="Invoice Prefix" htmlFor="st-inv-pre">
              <Input id="st-inv-pre" value={form.invoice_prefix} onChange={(e) => setForm((f) => ({ ...f, invoice_prefix: e.target.value.toUpperCase() }))} disabled={!canManage} placeholder="BB-INV" />
            </FormField>
          </div>
          <FormField label="Invoice Footer / Terms" htmlFor="st-inv-terms">
            <Textarea id="st-inv-terms" rows={2} value={form.invoice_terms} onChange={(e) => setForm((f) => ({ ...f, invoice_terms: e.target.value }))} disabled={!canManage} placeholder="Optional receipt / tax note preserved on newly issued invoices." />
          </FormField>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-gold-border/50">
            <Toggle id="st-email-en" label="Enable Order Confirmation Emails" description="Requires RESEND_API_KEY in Edge Function secrets" checked={form.email_notifications_enabled} onChange={(v) => setForm((f) => ({ ...f, email_notifications_enabled: v }))} disabled={!canManage} />
            <FormField label="Email Sender Name" htmlFor="st-em-name">
              <Input id="st-em-name" value={form.email_sender_name} onChange={(e) => setForm((f) => ({ ...f, email_sender_name: e.target.value }))} disabled={!canManage} placeholder="Bite & Bliss Patisserie" />
            </FormField>
            <FormField label="Email Sender Address" htmlFor="st-em-addr">
              <Input id="st-em-addr" type="email" value={form.email_sender_address} onChange={(e) => setForm((f) => ({ ...f, email_sender_address: e.target.value }))} disabled={!canManage} placeholder="orders@yourdomain.com" />
            </FormField>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-gold-border/50">
            <FormField label="Instagram URL" htmlFor="st-ig">
              <Input id="st-ig" value={form.instagram} onChange={(e) => setForm((f) => ({ ...f, instagram: e.target.value }))} disabled={!canManage} />
            </FormField>
            <FormField label="Facebook URL" htmlFor="st-fb">
              <Input id="st-fb" value={form.facebook} onChange={(e) => setForm((f) => ({ ...f, facebook: e.target.value }))} disabled={!canManage} />
            </FormField>
            <FormField label="WhatsApp Contact" htmlFor="st-wa">
              <Input id="st-wa" value={form.whatsapp} onChange={(e) => setForm((f) => ({ ...f, whatsapp: e.target.value }))} disabled={!canManage} />
            </FormField>
          </div>
        </div>
      </Card>

      {canManage && (
        <div className="flex justify-end">
          <Button type="submit" loading={saving}>
            Save Business Settings
          </Button>
        </div>
      )}
    </form>
  );
}
