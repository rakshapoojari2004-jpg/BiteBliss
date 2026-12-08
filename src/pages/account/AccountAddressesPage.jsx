import { useCallback, useEffect, useState } from 'react';
import { MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../hooks/useConfirm';
import { deleteMyAddress, fetchMyAddresses, saveMyAddress } from '../../services/customerService';
import { fetchPublicDeliveryConfig } from '../../services/storefrontService';
import { Button, ConfirmDialog, EmptyState, ErrorBanner, LoadingState, Modal, StatusBadge } from '../../components/common/UI';
import { FormField, Input, Select, Toggle } from '../../components/forms/FormControls';
import { getErrorMessage } from '../../utils/formatters';

const EMPTY_ADDR = {
  label: 'Home',
  recipient_name: '',
  phone: '',
  address_line_1: '',
  address_line_2: '',
  landmark: '',
  city: '',
  state: '',
  postal_code: '',
  is_default: false,
};

export function AccountAddressesPage() {
  const { customerProfile, profile } = useAuth();
  const { settings } = useStore();
  const toast = useToast();
  const { dialog, confirm } = useConfirm();

  const [addresses, setAddresses] = useState([]);
  const [zones, setZones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_ADDR);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [addrs, deliv] = await Promise.all([
        fetchMyAddresses(customerProfile?.id || null, profile?.id || null),
        fetchPublicDeliveryConfig().catch(() => ({ zones: [] })),
      ]);
      setAddresses(addrs);
      setZones(deliv.zones || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load saved addresses.'));
    } finally {
      setLoading(false);
    }
  }, [customerProfile?.id, profile?.id]);

  useEffect(() => {
    document.title = `Saved Addresses — ${settings?.store_name || 'Bite & Bliss'}`;
    load();
  }, [load, settings?.store_name]);

  const openNew = () => {
    setEditing(null);
    setForm({
      ...EMPTY_ADDR,
      recipient_name: customerProfile?.full_name || profile?.full_name || '',
      phone: customerProfile?.phone || profile?.phone || '',
      is_default: addresses.length === 0,
    });
    setModalOpen(true);
  };

  const openEdit = (addr) => {
    setEditing(addr);
    setForm({
      label: addr.label || 'Home',
      recipient_name: addr.recipient_name || '',
      phone: addr.phone || '',
      address_line_1: addr.address_line_1 || '',
      address_line_2: addr.address_line_2 || '',
      landmark: addr.landmark || '',
      city: addr.city || '',
      state: addr.state || '',
      postal_code: addr.postal_code || '',
      is_default: Boolean(addr.is_default),
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.recipient_name.trim() || !form.phone.trim() || !form.address_line_1.trim() || !form.city.trim() || !form.state.trim() || !form.postal_code.trim()) {
      toast.error('Please fill all required address fields.');
      return;
    }
    setSaving(true);
    try {
      await saveMyAddress(
        customerProfile?.id || null,
        {
          label: form.label.trim() || 'Home',
          recipient_name: form.recipient_name.trim(),
          phone: form.phone.trim(),
          address_line_1: form.address_line_1.trim(),
          address_line_2: form.address_line_2.trim() || null,
          landmark: form.landmark.trim() || null,
          city: form.city.trim(),
          state: form.state.trim(),
          postal_code: form.postal_code.trim(),
          is_default: Boolean(form.is_default),
        },
        editing?.id || null,
        profile?.id || null
      );
      toast.success(editing ? 'Address updated.' : 'Address added.');
      setModalOpen(false);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to save address.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (addr) => {
    const ok = await confirm({
      title: 'Delete Address',
      message: `Remove "${addr.label || 'Saved'}" address at ${addr.address_line_1}?`,
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteMyAddress(customerProfile?.id || null, addr.id, profile?.id || null);
      toast.success('Address removed.');
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const checkServiceable = (pin) => {
    if (zones.length === 0) return null;
    return zones.find((z) => (z.postal_codes || []).includes(String(pin || '').trim())) || false;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-ivory">Saved Addresses</h1>
          <p className="text-sm text-cream mt-1">Manage delivery addresses for faster checkout.</p>
        </div>
        <Button onClick={openNew}>
          <Plus className="w-4 h-4" /> Add Address
        </Button>
      </div>

      <ErrorBanner message={error} onRetry={load} />

      {loading ? (
        <LoadingState message="Loading saved addresses..." />
      ) : addresses.length === 0 ? (
        <EmptyState
          title="No saved addresses"
          description="Add a delivery address so you can select it quickly at checkout."
          action={
            <Button onClick={openNew}>
              <MapPin className="w-4 h-4" /> Add Your First Address
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {addresses.map((addr) => {
            const zone = checkServiceable(addr.postal_code);
            return (
              <div key={addr.id} className="rounded-xl bg-charcoal border border-gold-border/80 p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-serif text-xl text-ivory">{addr.label || 'Address'}</span>
                    {addr.is_default && <StatusBadge tone="gold">Default</StatusBadge>}
                    {zone && <StatusBadge tone="success">Delivery Available ({zone.zone_name})</StatusBadge>}
                    {zone === false && <StatusBadge tone="warning">Outside Delivery PINs</StatusBadge>}
                  </div>
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="sm" onClick={() => openEdit(addr)} aria-label="Edit address">
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <Button variant="ghost" size="sm" className="text-danger" onClick={() => handleDelete(addr)} aria-label="Delete address">
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
                <div className="text-sm text-cream space-y-0.5">
                  <p className="text-ivory font-medium">
                    {addr.recipient_name} • {addr.phone}
                  </p>
                  <p>{addr.address_line_1}</p>
                  {addr.address_line_2 && <p>{addr.address_line_2}</p>}
                  {addr.landmark && <p className="text-xs text-taupe">Landmark: {addr.landmark}</p>}
                  <p>
                    {addr.city}, {addr.state} — {addr.postal_code}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} title={editing ? 'Edit Address' : 'Add New Address'} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Address Type" htmlFor="ad-type">
              <Select id="ad-type" value={form.label} onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}>
                <option value="Home">Home</option>
                <option value="Work">Work</option>
                <option value="Other">Other</option>
              </Select>
            </FormField>
            <FormField label="Recipient Full Name" htmlFor="ad-name" required>
              <Input id="ad-name" value={form.recipient_name} onChange={(e) => setForm((f) => ({ ...f, recipient_name: e.target.value }))} />
            </FormField>
            <FormField label="Phone Number" htmlFor="ad-phone" required>
              <Input id="ad-phone" type="tel" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
            </FormField>
            <FormField label="Postal Code (PIN)" htmlFor="ad-pin" required>
              <Input id="ad-pin" value={form.postal_code} onChange={(e) => setForm((f) => ({ ...f, postal_code: e.target.value }))} />
            </FormField>
          </div>

          <FormField label="House / Flat / Building" htmlFor="ad-line1" required>
            <Input id="ad-line1" value={form.address_line_1} onChange={(e) => setForm((f) => ({ ...f, address_line_1: e.target.value }))} />
          </FormField>
          <FormField label="Street / Area / Locality" htmlFor="ad-line2">
            <Input id="ad-line2" value={form.address_line_2} onChange={(e) => setForm((f) => ({ ...f, address_line_2: e.target.value }))} />
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="Landmark" htmlFor="ad-land">
              <Input id="ad-land" value={form.landmark} onChange={(e) => setForm((f) => ({ ...f, landmark: e.target.value }))} />
            </FormField>
            <FormField label="City" htmlFor="ad-city" required>
              <Input id="ad-city" value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} />
            </FormField>
            <FormField label="State" htmlFor="ad-state" required>
              <Input id="ad-state" value={form.state} onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))} />
            </FormField>
          </div>

          <Toggle id="ad-default" label="Set as default delivery address" checked={form.is_default} onChange={(v) => setForm((f) => ({ ...f, is_default: v }))} />

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Update Address' : 'Save Address'}
            </Button>
          </div>
        </form>
      </Modal>
      <ConfirmDialog dialog={dialog} />
    </div>
  );
}
