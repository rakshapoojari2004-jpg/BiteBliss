import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Power } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { fetchCoupons, saveCoupon } from '../../services/commerceService';
import { Button, ErrorBanner, Modal, StatusBadge } from '../../components/common/UI';
import { DataTable } from '../../components/tables/DataTable';
import { FormField, Input, Select, Textarea, Toggle } from '../../components/forms/FormControls';
import { formatCurrency, formatDate, getErrorMessage, toDateTimeLocalValue } from '../../utils/formatters';
import { validateCoupon } from '../../utils/validators';

const EMPTY_COUPON = {
  code: '',
  description: '',
  discount_type: 'percentage',
  discount_value: '',
  min_order_amount: '0',
  max_discount_amount: '',
  valid_from: '',
  valid_until: '',
  usage_limit: '',
  per_customer_limit: '1',
  is_stackable: false,
  is_active: true,
};

export function CouponsPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('coupons.manage');
  const toast = useToast();

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_COUPON);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setRows(await fetchCoupons());
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load coupons.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_COUPON);
    setErrors({});
    setModalOpen(true);
  };

  const openEdit = (c) => {
    setEditing(c);
    setForm({
      code: c.code || '',
      description: c.description || '',
      discount_type: c.discount_type || 'percentage',
      discount_value: c.discount_value ?? '',
      min_order_amount: c.min_order_amount ?? '0',
      max_discount_amount: c.max_discount_amount ?? '',
      valid_from: toDateTimeLocalValue(c.valid_from),
      valid_until: toDateTimeLocalValue(c.valid_until),
      usage_limit: c.usage_limit ?? '',
      per_customer_limit: c.per_customer_limit ?? '1',
      is_stackable: Boolean(c.is_stackable),
      is_active: Boolean(c.is_active),
    });
    setErrors({});
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const errs = validateCoupon(form);
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    try {
      await saveCoupon(
        {
          code: form.code.trim().toUpperCase(),
          description: form.description.trim() || null,
          discount_type: form.discount_type,
          discount_value: Number(form.discount_value),
          min_order_amount: Number(form.min_order_amount || 0),
          max_discount_amount: form.max_discount_amount !== '' ? Number(form.max_discount_amount) : null,
          valid_from: new Date(form.valid_from).toISOString(),
          valid_until: new Date(form.valid_until).toISOString(),
          usage_limit: form.usage_limit !== '' ? Number(form.usage_limit) : null,
          per_customer_limit: form.per_customer_limit !== '' ? Number(form.per_customer_limit) : null,
          is_stackable: Boolean(form.is_stackable),
          is_active: Boolean(form.is_active),
        },
        editing?.id || null
      );
      toast.success(editing ? 'Coupon updated.' : 'Coupon created.');
      setModalOpen(false);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      key: 'code',
      label: 'Code',
      render: (c) => (
        <div>
          <p className="font-semibold text-gold-light tracking-wider">{c.code}</p>
          <p className="text-xs text-taupe">{c.description || '—'}</p>
        </div>
      ),
    },
    {
      key: 'discount',
      label: 'Discount',
      cellClass: 'tabular-nums',
      render: (c) =>
        c.discount_type === 'percentage' ? `${c.discount_value}%` : formatCurrency(c.discount_value),
    },
    {
      key: 'min_order_amount',
      label: 'Min Order',
      cellClass: 'tabular-nums',
      render: (c) => formatCurrency(c.min_order_amount),
    },
    {
      key: 'validity',
      label: 'Validity',
      render: (c) => (
        <span className="text-xs text-cream">
          {formatDate(c.valid_from)} — {formatDate(c.valid_until)}
        </span>
      ),
    },
    {
      key: 'usage',
      label: 'Usage',
      cellClass: 'tabular-nums text-xs',
      render: (c) => `${c.times_used} / ${c.usage_limit ?? '∞'}`,
    },
    {
      key: 'is_active',
      label: 'Status',
      render: (c) => {
        const expired = new Date(c.valid_until) < new Date();
        if (expired) return <StatusBadge tone="warning">Expired</StatusBadge>;
        return <StatusBadge tone={c.is_active ? 'success' : 'neutral'}>{c.is_active ? 'Active' : 'Inactive'}</StatusBadge>;
      },
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (c) =>
        canManage ? (
          <div className="flex items-center gap-1.5">
            <Button variant="ghost" size="sm" onClick={() => openEdit(c)}>
              <Pencil className="w-4 h-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={async () => {
                await saveCoupon({ code: c.code, is_active: !c.is_active }, c.id);
                load();
              }}
            >
              <Power className="w-4 h-4" />
            </Button>
          </div>
        ) : (
          <span className="text-xs text-taupe">View only</span>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex justify-between items-center gap-3">
        <p className="text-xs text-taupe">Coupons default to non-stackable unless explicitly enabled and confirmed by business policy.</p>
        {canManage && (
          <Button onClick={openCreate}>
            <Plus className="w-4 h-4" /> Create Coupon
          </Button>
        )}
      </div>

      <ErrorBanner message={error} onRetry={load} />

      <DataTable
        columns={columns}
        rows={rows}
        loading={loading}
        emptyTitle="No coupons configured"
        emptyDescription="Create promotional coupon codes with validity dates, minimum order value, and usage limits."
      />

      <Modal open={modalOpen} title={editing ? 'Edit Coupon' : 'Create Coupon'} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Coupon Code" htmlFor="cp-code" required error={errors.code}>
              <Input
                id="cp-code"
                value={form.code}
                onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                placeholder="BLISS10"
              />
            </FormField>
            <FormField label="Discount Type" htmlFor="cp-type">
              <Select
                id="cp-type"
                value={form.discount_type}
                onChange={(e) => setForm((f) => ({ ...f, discount_type: e.target.value }))}
              >
                <option value="percentage">Percentage (%)</option>
                <option value="fixed_amount">Fixed Amount (₹)</option>
              </Select>
            </FormField>
            <FormField label="Discount Value" htmlFor="cp-val" required error={errors.discount_value}>
              <Input
                id="cp-val"
                type="number"
                step="0.01"
                value={form.discount_value}
                onChange={(e) => setForm((f) => ({ ...f, discount_value: e.target.value }))}
              />
            </FormField>
            <FormField label="Minimum Order (₹)" htmlFor="cp-min" error={errors.min_order_amount}>
              <Input
                id="cp-min"
                type="number"
                step="0.01"
                value={form.min_order_amount}
                onChange={(e) => setForm((f) => ({ ...f, min_order_amount: e.target.value }))}
              />
            </FormField>
            <FormField label="Max Discount Cap (₹)" htmlFor="cp-max">
              <Input
                id="cp-max"
                type="number"
                step="0.01"
                value={form.max_discount_amount}
                onChange={(e) => setForm((f) => ({ ...f, max_discount_amount: e.target.value }))}
              />
            </FormField>
            <FormField label="Total Usage Limit" htmlFor="cp-limit">
              <Input
                id="cp-limit"
                type="number"
                min="1"
                value={form.usage_limit}
                onChange={(e) => setForm((f) => ({ ...f, usage_limit: e.target.value }))}
                placeholder="Unlimited if blank"
              />
            </FormField>
            <FormField label="Valid From" htmlFor="cp-from" required error={errors.valid_from}>
              <Input
                id="cp-from"
                type="datetime-local"
                value={form.valid_from}
                onChange={(e) => setForm((f) => ({ ...f, valid_from: e.target.value }))}
              />
            </FormField>
            <FormField label="Valid Until" htmlFor="cp-until" required error={errors.valid_until}>
              <Input
                id="cp-until"
                type="datetime-local"
                value={form.valid_until}
                onChange={(e) => setForm((f) => ({ ...f, valid_until: e.target.value }))}
              />
            </FormField>
          </div>

          <FormField label="Description" htmlFor="cp-desc">
            <Textarea id="cp-desc" rows={2} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Toggle
              id="cp-stack"
              label="Allow Stacking"
              description="Keep off unless business approves multi-coupon stacking."
              checked={form.is_stackable}
              onChange={(val) => setForm((f) => ({ ...f, is_stackable: val }))}
            />
            <Toggle
              id="cp-active"
              label="Active Coupon"
              checked={form.is_active}
              onChange={(val) => setForm((f) => ({ ...f, is_active: val }))}
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Update Coupon' : 'Create Coupon'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
