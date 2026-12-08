import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { fetchBusinessSettings, updateBusinessSettings } from '../../services/operationsService';
import { deleteBucketImage, uploadBucketImage } from '../../services/storageService';
import { Button, Card, ErrorBanner, LoadingState } from '../../components/common/UI';
import { FormField, ImageUploadButton, Input, Select, Textarea, Toggle } from '../../components/forms/FormControls';
import { getErrorMessage } from '../../utils/formatters';

export function SettingsPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('settings.manage');
  const toast = useToast();

  const [settingsId, setSettingsId] = useState(null);
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchBusinessSettings();
      setSettingsId(data.id);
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
        pickup_enabled: Boolean(data.pickup_enabled),
        pickup_address: data.pickup_address || '',
        pickup_instructions: data.pickup_instructions || '',
        default_cutoff_hours: data.default_cutoff_hours ?? 2,
        coupons_stackable: Boolean(data.coupons_stackable),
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
    setSaving(true);
    try {
      await updateBusinessSettings(settingsId, {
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
        pickup_enabled: Boolean(form.pickup_enabled),
        pickup_address: form.pickup_address.trim() || null,
        pickup_instructions: form.pickup_instructions.trim() || null,
        default_cutoff_hours: Number(form.default_cutoff_hours || 0),
        coupons_stackable: Boolean(form.coupons_stackable),
      });
      toast.success('Business and brand settings saved.');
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
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <FormField label="Legal Business Name" htmlFor="st-legal">
              <Input id="st-legal" value={form.legal_business_name} onChange={(e) => setForm((f) => ({ ...f, legal_business_name: e.target.value }))} disabled={!canManage} />
            </FormField>
            <FormField label="GSTIN (Only if registered)" htmlFor="st-gstin">
              <Input id="st-gstin" value={form.gstin} onChange={(e) => setForm((f) => ({ ...f, gstin: e.target.value.toUpperCase() }))} disabled={!canManage || !form.is_gst_registered} />
            </FormField>
            <FormField label="FSSAI Licence Number" htmlFor="st-fssai">
              <Input id="st-fssai" value={form.fssai_number} onChange={(e) => setForm((f) => ({ ...f, fssai_number: e.target.value }))} disabled={!canManage} />
            </FormField>
          </div>
        </div>
      </Card>

      <Card title="Customer Pickup, Cut-Off & SEO">
        <div className="space-y-4">
          <Toggle
            id="st-pickup"
            label="Enable Customer Pickup"
            checked={form.pickup_enabled}
            onChange={(v) => setForm((f) => ({ ...f, pickup_enabled: v }))}
            disabled={!canManage}
          />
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
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
