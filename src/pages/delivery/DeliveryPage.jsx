import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  fetchDeliverySlots,
  fetchDeliveryZones,
  saveDeliverySlot,
  saveDeliveryZone,
} from '../../services/operationsService';
import { Button, Card, ErrorBanner, Modal, StatusBadge } from '../../components/common/UI';
import { DataTable } from '../../components/tables/DataTable';
import { FormField, Input, Textarea, Toggle } from '../../components/forms/FormControls';
import { formatCurrency, getErrorMessage } from '../../utils/formatters';

const EMPTY_ZONE = {
  zone_name: '',
  city: '',
  postal_codes: '',
  delivery_charge: '0',
  min_order_amount: '0',
  free_delivery_above: '',
  notes: '',
  is_active: true,
};

const EMPTY_SLOT = {
  slot_label: '',
  start_time: '10:00',
  end_time: '13:00',
  max_orders: '',
  cutoff_hours_before: '2',
  display_order: '0',
  is_active: true,
};

export function DeliveryPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('delivery.manage');
  const toast = useToast();

  const [zones, setZones] = useState([]);
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [zoneModal, setZoneModal] = useState(false);
  const [editingZone, setEditingZone] = useState(null);
  const [zoneForm, setZoneForm] = useState(EMPTY_ZONE);

  const [slotModal, setSlotModal] = useState(false);
  const [editingSlot, setEditingSlot] = useState(null);
  const [slotForm, setSlotForm] = useState(EMPTY_SLOT);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [z, s] = await Promise.all([fetchDeliveryZones(), fetchDeliverySlots()]);
      setZones(z);
      setSlots(s);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load delivery settings.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveZone = async (e) => {
    e.preventDefault();
    if (!zoneForm.zone_name.trim() || !zoneForm.city.trim()) {
      toast.error('Zone name and city are required.');
      return;
    }
    setSaving(true);
    try {
      const pins = zoneForm.postal_codes
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean);
      await saveDeliveryZone(
        {
          zone_name: zoneForm.zone_name.trim(),
          city: zoneForm.city.trim(),
          postal_codes: pins,
          delivery_charge: Number(zoneForm.delivery_charge || 0),
          min_order_amount: Number(zoneForm.min_order_amount || 0),
          free_delivery_above: zoneForm.free_delivery_above !== '' ? Number(zoneForm.free_delivery_above) : null,
          notes: zoneForm.notes.trim() || null,
          is_active: Boolean(zoneForm.is_active),
        },
        editingZone?.id || null
      );
      toast.success('Delivery zone saved.');
      setZoneModal(false);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSlot = async (e) => {
    e.preventDefault();
    if (!slotForm.slot_label.trim()) {
      toast.error('Slot label is required.');
      return;
    }
    if (slotForm.end_time <= slotForm.start_time) {
      toast.error('End time must be after start time.');
      return;
    }
    setSaving(true);
    try {
      await saveDeliverySlot(
        {
          slot_label: slotForm.slot_label.trim(),
          start_time: slotForm.start_time,
          end_time: slotForm.end_time,
          max_orders: slotForm.max_orders !== '' ? Number(slotForm.max_orders) : null,
          cutoff_hours_before: Number(slotForm.cutoff_hours_before || 2),
          display_order: Number(slotForm.display_order || 0),
          is_active: Boolean(slotForm.is_active),
        },
        editingSlot?.id || null
      );
      toast.success('Delivery slot saved.');
      setSlotModal(false);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl bg-charcoal border border-gold-border/70 p-4 text-xs text-cream">
        Initial launch serves a <strong className="text-gold-light">local delivery area in India</strong> plus configurable pickup (under Brand &amp; Store Settings). Add only confirmed serviceable PIN codes, charges, and slots.
      </div>

      <ErrorBanner message={error} onRetry={load} />

      <Card
        title="Local Delivery Zones"
        subtitle="Serviceable postal codes and zone-level charges"
        action={
          canManage && (
            <Button
              size="sm"
              onClick={() => {
                setEditingZone(null);
                setZoneForm(EMPTY_ZONE);
                setZoneModal(true);
              }}
            >
              <Plus className="w-4 h-4" /> Add Delivery Zone
            </Button>
          )
        }
      >
        <DataTable
          loading={loading}
          rows={zones}
          emptyTitle="No delivery zones configured"
          emptyDescription="Add confirmed local delivery zones and postal codes."
          columns={[
            {
              key: 'zone_name',
              label: 'Zone',
              render: (z) => (
                <div>
                  <p className="font-medium text-ivory">{z.zone_name}</p>
                  <p className="text-xs text-taupe">{z.city}</p>
                </div>
              ),
            },
            {
              key: 'postal_codes',
              label: 'Postal Codes',
              render: (z) => (z.postal_codes || []).join(', ') || '—',
            },
            {
              key: 'delivery_charge',
              label: 'Delivery Charge',
              cellClass: 'tabular-nums',
              render: (z) => formatCurrency(z.delivery_charge),
            },
            {
              key: 'min_order_amount',
              label: 'Min Order',
              cellClass: 'tabular-nums',
              render: (z) => formatCurrency(z.min_order_amount),
            },
            {
              key: 'is_active',
              label: 'Status',
              render: (z) => <StatusBadge tone={z.is_active ? 'success' : 'neutral'}>{z.is_active ? 'Active' : 'Inactive'}</StatusBadge>,
            },
            {
              key: 'actions',
              label: '',
              render: (z) =>
                canManage && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setEditingZone(z);
                      setZoneForm({
                        zone_name: z.zone_name,
                        city: z.city,
                        postal_codes: (z.postal_codes || []).join(', '),
                        delivery_charge: z.delivery_charge,
                        min_order_amount: z.min_order_amount,
                        free_delivery_above: z.free_delivery_above ?? '',
                        notes: z.notes || '',
                        is_active: z.is_active,
                      });
                      setZoneModal(true);
                    }}
                  >
                    <Pencil className="w-4 h-4" />
                  </Button>
                ),
            },
          ]}
        />
      </Card>

      <Card
        title="Delivery Time Slots"
        subtitle="Scheduled delivery windows, capacity, and cut-off hours"
        action={
          canManage && (
            <Button
              size="sm"
              onClick={() => {
                setEditingSlot(null);
                setSlotForm(EMPTY_SLOT);
                setSlotModal(true);
              }}
            >
              <Plus className="w-4 h-4" /> Add Time Slot
            </Button>
          )
        }
      >
        <DataTable
          loading={loading}
          rows={slots}
          emptyTitle="No delivery slots configured"
          emptyDescription="Add confirmed delivery time windows when ready."
          columns={[
            { key: 'slot_label', label: 'Slot Label' },
            {
              key: 'window',
              label: 'Window',
              cellClass: 'tabular-nums',
              render: (s) => `${s.start_time.slice(0, 5)} – ${s.end_time.slice(0, 5)}`,
            },
            {
              key: 'cutoff_hours_before',
              label: 'Cut-off',
              cellClass: 'tabular-nums',
              render: (s) => `${s.cutoff_hours_before}h before`,
            },
            {
              key: 'max_orders',
              label: 'Max Orders',
              cellClass: 'tabular-nums',
              render: (s) => s.max_orders ?? 'Unlimited',
            },
            {
              key: 'is_active',
              label: 'Status',
              render: (s) => <StatusBadge tone={s.is_active ? 'success' : 'neutral'}>{s.is_active ? 'Active' : 'Inactive'}</StatusBadge>,
            },
            {
              key: 'actions',
              label: '',
              render: (s) =>
                canManage && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setEditingSlot(s);
                      setSlotForm({
                        slot_label: s.slot_label,
                        start_time: s.start_time.slice(0, 5),
                        end_time: s.end_time.slice(0, 5),
                        max_orders: s.max_orders ?? '',
                        cutoff_hours_before: s.cutoff_hours_before,
                        display_order: s.display_order,
                        is_active: s.is_active,
                      });
                      setSlotModal(true);
                    }}
                  >
                    <Pencil className="w-4 h-4" />
                  </Button>
                ),
            },
          ]}
        />
      </Card>

      <Modal open={zoneModal} title={editingZone ? 'Edit Delivery Zone' : 'Add Delivery Zone'} onClose={() => setZoneModal(false)}>
        <form onSubmit={handleSaveZone} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Zone Name" htmlFor="dz-name" required>
              <Input id="dz-name" value={zoneForm.zone_name} onChange={(e) => setZoneForm((f) => ({ ...f, zone_name: e.target.value }))} />
            </FormField>
            <FormField label="City" htmlFor="dz-city" required>
              <Input id="dz-city" value={zoneForm.city} onChange={(e) => setZoneForm((f) => ({ ...f, city: e.target.value }))} />
            </FormField>
            <FormField label="Delivery Charge (₹)" htmlFor="dz-fee">
              <Input id="dz-fee" type="number" step="0.01" min="0" value={zoneForm.delivery_charge} onChange={(e) => setZoneForm((f) => ({ ...f, delivery_charge: e.target.value }))} />
            </FormField>
            <FormField label="Minimum Order (₹)" htmlFor="dz-min">
              <Input id="dz-min" type="number" step="0.01" min="0" value={zoneForm.min_order_amount} onChange={(e) => setZoneForm((f) => ({ ...f, min_order_amount: e.target.value }))} />
            </FormField>
            <FormField label="Free Delivery Above (₹)" htmlFor="dz-free">
              <Input id="dz-free" type="number" step="0.01" min="0" value={zoneForm.free_delivery_above} onChange={(e) => setZoneForm((f) => ({ ...f, free_delivery_above: e.target.value }))} />
            </FormField>
          </div>
          <FormField label="Serviceable Postal Codes" htmlFor="dz-pins" hint="Comma-separated 6-digit Indian PIN codes">
            <Input id="dz-pins" value={zoneForm.postal_codes} onChange={(e) => setZoneForm((f) => ({ ...f, postal_codes: e.target.value }))} />
          </FormField>
          <FormField label="Notes" htmlFor="dz-notes">
            <Textarea id="dz-notes" rows={2} value={zoneForm.notes} onChange={(e) => setZoneForm((f) => ({ ...f, notes: e.target.value }))} />
          </FormField>
          <Toggle id="dz-active" label="Active Delivery Zone" checked={zoneForm.is_active} onChange={(v) => setZoneForm((f) => ({ ...f, is_active: v }))} />
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setZoneModal(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Save Zone</Button>
          </div>
        </form>
      </Modal>

      <Modal open={slotModal} title={editingSlot ? 'Edit Delivery Slot' : 'Add Delivery Slot'} onClose={() => setSlotModal(false)}>
        <form onSubmit={handleSaveSlot} className="space-y-4">
          <FormField label="Slot Label" htmlFor="ds-label" required>
            <Input id="ds-label" value={slotForm.slot_label} onChange={(e) => setSlotForm((f) => ({ ...f, slot_label: e.target.value }))} placeholder="Morning (10:00 AM - 1:00 PM)" />
          </FormField>
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Start Time" htmlFor="ds-start" required>
              <Input id="ds-start" type="time" value={slotForm.start_time} onChange={(e) => setSlotForm((f) => ({ ...f, start_time: e.target.value }))} />
            </FormField>
            <FormField label="End Time" htmlFor="ds-end" required>
              <Input id="ds-end" type="time" value={slotForm.end_time} onChange={(e) => setSlotForm((f) => ({ ...f, end_time: e.target.value }))} />
            </FormField>
            <FormField label="Cut-off Hours Before" htmlFor="ds-cut">
              <Input id="ds-cut" type="number" min="0" value={slotForm.cutoff_hours_before} onChange={(e) => setSlotForm((f) => ({ ...f, cutoff_hours_before: e.target.value }))} />
            </FormField>
            <FormField label="Max Orders (Optional)" htmlFor="ds-max">
              <Input id="ds-max" type="number" min="1" value={slotForm.max_orders} onChange={(e) => setSlotForm((f) => ({ ...f, max_orders: e.target.value }))} />
            </FormField>
          </div>
          <Toggle id="ds-active" label="Active Time Slot" checked={slotForm.is_active} onChange={(v) => setSlotForm((f) => ({ ...f, is_active: v }))} />
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setSlotModal(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Save Slot</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
