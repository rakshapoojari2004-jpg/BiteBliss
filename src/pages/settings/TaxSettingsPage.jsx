import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { fetchTaxConfigurations, saveTaxConfiguration } from '../../services/operationsService';
import { Button, ErrorBanner, Modal, StatusBadge } from '../../components/common/UI';
import { DataTable } from '../../components/tables/DataTable';
import { FormField, Input, Select, Textarea, Toggle } from '../../components/forms/FormControls';
import { getErrorMessage } from '../../utils/formatters';
import { GST_RATE_OPTIONS } from '../../utils/pricing';

const EMPTY_TAX = {
  name: '',
  description: '',
  tax_type: 'gst',
  pricing_mode: 'exclusive',
  is_intra_state_default: true,
  effective_from: '',
  effective_to: '',
  is_active: false,
  notes: '',
  cgst: '0',
  sgst: '0',
  igst: '0',
};

export function TaxSettingsPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('settings.manage');
  const toast = useToast();

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_TAX);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setRows(await fetchTaxConfigurations());
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load tax configurations.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openEdit = (t) => {
    setEditing(t);
    const getRate = (type) => t.tax_components?.find((c) => c.component_type === type)?.rate_percent ?? '0';
    setForm({
      name: t.name || '',
      description: t.description || '',
      tax_type: t.tax_type || 'gst',
      pricing_mode: t.pricing_mode || 'exclusive',
      is_intra_state_default: Boolean(t.is_intra_state_default),
      effective_from: t.effective_from || '',
      effective_to: t.effective_to || '',
      is_active: Boolean(t.is_active),
      notes: t.notes || '',
      cgst: String(getRate('CGST')),
      sgst: String(getRate('SGST')),
      igst: String(getRate('IGST')),
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error('Tax configuration name is required.');
      return;
    }
    setSaving(true);
    try {
      const components =
        form.tax_type === 'gst'
          ? [
              { component_type: 'CGST', rate_percent: Number(form.cgst || 0), is_active: true },
              { component_type: 'SGST', rate_percent: Number(form.sgst || 0), is_active: true },
              { component_type: 'IGST', rate_percent: Number(form.igst || 0), is_active: true },
            ]
          : [{ component_type: 'NONE', rate_percent: 0, is_active: true }];

      await saveTaxConfiguration(
        {
          name: form.name.trim(),
          description: form.description.trim() || null,
          tax_type: form.tax_type,
          pricing_mode: form.pricing_mode || 'exclusive',
          rate_percent: Number(form.igst || Number(form.cgst || 0) + Number(form.sgst || 0)),
          is_intra_state_default: Boolean(form.is_intra_state_default),
          effective_from: form.effective_from || null,
          effective_to: form.effective_to || null,
          is_active: Boolean(form.is_active),
          notes: form.notes.trim() || null,
        },
        components,
        editing?.id || null
      );
      toast.success('Tax configuration saved.');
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
      key: 'name',
      label: 'Configuration Name',
      render: (t) => (
        <div>
          <p className="font-medium text-ivory">{t.name}</p>
          <p className="text-xs text-taupe">{t.description || '—'}</p>
        </div>
      ),
    },
    { key: 'tax_type', label: 'Type', render: (t) => t.tax_type.toUpperCase() },
    {
      key: 'components',
      label: 'Components',
      render: (t) =>
        (t.tax_components || []).length > 0
          ? t.tax_components.map((c) => `${c.component_type}: ${c.rate_percent}%`).join(' • ')
          : '—',
    },
    {
      key: 'is_active',
      label: 'Status',
      render: (t) => <StatusBadge tone={t.is_active ? 'success' : 'neutral'}>{t.is_active ? 'Active' : 'Draft / Inactive'}</StatusBadge>,
    },
    {
      key: 'actions',
      label: '',
      render: (t) =>
        canManage && (
          <Button variant="ghost" size="sm" onClick={() => openEdit(t)}>
            <Pencil className="w-4 h-4" />
          </Button>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-cream">
          Configure CGST, SGST, and IGST rules applied to eligible items and orders.
        </p>
        {canManage && (
          <Button
            onClick={() => {
              setEditing(null);
              setForm(EMPTY_TAX);
              setModalOpen(true);
            }}
          >
            <Plus className="w-4 h-4" /> Add Tax Configuration
          </Button>
        )}
      </div>

      <ErrorBanner message={error} onRetry={load} />

      {!loading && rows.length > 0 && !Object.prototype.hasOwnProperty.call(rows[0] || {}, 'pricing_mode') && (
        <div role="status" className="rounded-xl bg-charcoal border border-warning/40 p-3.5 text-xs text-cream">
          <strong className="text-warning">Phase 4 Tax Columns Pending:</strong> Execute{' '}
          <code className="text-gold-light">database_phase4_migration.sql</code> in Supabase SQL Editor to persist
          inclusive/exclusive pricing modes and GST rate percentages.
        </div>
      )}

      <DataTable
        columns={columns}
        rows={rows}
        loading={loading}
        emptyTitle="No tax configurations created"
        emptyDescription="Configure CGST, SGST, or IGST rules for the storefront and billing."
      />

      <Modal open={modalOpen} title={editing ? 'Edit Tax Configuration' : 'New Tax Configuration'} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Configuration Name" htmlFor="tx-name" required>
              <Input id="tx-name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
            </FormField>
            <FormField label="Tax Type" htmlFor="tx-type">
              <Select id="tx-type" value={form.tax_type} onChange={(e) => setForm((f) => ({ ...f, tax_type: e.target.value }))}>
                <option value="none">No Tax (Unregistered / Exempt)</option>
                <option value="gst">GST (CGST / SGST / IGST)</option>
                <option value="other">Other</option>
              </Select>
            </FormField>
            <FormField label="Effective From" htmlFor="tx-from">
              <Input id="tx-from" type="date" value={form.effective_from} onChange={(e) => setForm((f) => ({ ...f, effective_from: e.target.value }))} />
            </FormField>
            <FormField label="Effective To" htmlFor="tx-to">
              <Input id="tx-to" type="date" value={form.effective_to} onChange={(e) => setForm((f) => ({ ...f, effective_to: e.target.value }))} />
            </FormField>
          </div>

          {form.tax_type === 'gst' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-taupe">Quick GST Rate Presets:</span>
                <div className="flex flex-wrap gap-1.5">
                  {GST_RATE_OPTIONS.map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          cgst: String(rate / 2),
                          sgst: String(rate / 2),
                          igst: String(rate),
                        }))
                      }
                      className="px-2.5 py-1 rounded border border-gold-border bg-midnight text-xs text-gold-light hover:border-gold"
                    >
                      {rate}%
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <FormField label="Pricing Mode" htmlFor="tx-mode">
                  <Select id="tx-mode" value={form.pricing_mode} onChange={(e) => setForm((f) => ({ ...f, pricing_mode: e.target.value }))}>
                    <option value="exclusive">Exclusive (Added on top)</option>
                    <option value="inclusive">Inclusive (Included in price)</option>
                  </Select>
                </FormField>
                <FormField label="CGST (%)" htmlFor="tx-cgst">
                  <Input id="tx-cgst" type="number" step="0.001" min="0" max="100" value={form.cgst} onChange={(e) => setForm((f) => ({ ...f, cgst: e.target.value }))} />
                </FormField>
                <FormField label="SGST (%)" htmlFor="tx-sgst">
                  <Input id="tx-sgst" type="number" step="0.001" min="0" max="100" value={form.sgst} onChange={(e) => setForm((f) => ({ ...f, sgst: e.target.value }))} />
                </FormField>
                <FormField label="IGST (%)" htmlFor="tx-igst">
                  <Input id="tx-igst" type="number" step="0.001" min="0" max="100" value={form.igst} onChange={(e) => setForm((f) => ({ ...f, igst: e.target.value }))} />
                </FormField>
              </div>
            </div>
          )}

          <FormField label="Description" htmlFor="tx-desc">
            <Textarea id="tx-desc" rows={2} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
          </FormField>

          <Toggle
            id="tx-active"
            label="Active Tax Configuration"
            description="Enable this configuration for active tax calculations."
            checked={form.is_active}
            onChange={(v) => setForm((f) => ({ ...f, is_active: v }))}
          />

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Save Configuration</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
