import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Power } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { fetchSuppliers, saveSupplier } from '../../services/catalogService';
import { Button, ErrorBanner, Modal, StatusBadge } from '../../components/common/UI';
import { DataTable } from '../../components/tables/DataTable';
import { FormField, Input, Textarea, Toggle } from '../../components/forms/FormControls';
import { getErrorMessage } from '../../utils/formatters';

const EMPTY_SUPPLIER = {
  name: '',
  contact_person: '',
  phone: '',
  email: '',
  address: '',
  supplied_categories: '',
  notes: '',
  is_active: true,
};

export function SuppliersPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('suppliers.manage');
  const toast = useToast();

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_SUPPLIER);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setRows(await fetchSuppliers());
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load suppliers.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_SUPPLIER);
    setModalOpen(true);
  };

  const openEdit = (s) => {
    setEditing(s);
    setForm({
      name: s.name || '',
      contact_person: s.contact_person || '',
      phone: s.phone || '',
      email: s.email || '',
      address: s.address || '',
      supplied_categories: (s.supplied_categories || []).join(', '),
      notes: s.notes || '',
      is_active: s.is_active ?? true,
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error('Supplier name is required.');
      return;
    }
    setSaving(true);
    try {
      const cats = form.supplied_categories
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);

      await saveSupplier(
        {
          name: form.name.trim(),
          contact_person: form.contact_person.trim() || null,
          phone: form.phone.trim() || null,
          email: form.email.trim() || null,
          address: form.address.trim() || null,
          supplied_categories: cats,
          notes: form.notes.trim() || null,
          is_active: Boolean(form.is_active),
        },
        editing?.id || null
      );
      toast.success(editing ? 'Supplier updated.' : 'Supplier added.');
      setModalOpen(false);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to save supplier.'));
    } finally {
      setSaving(false);
    }
  };

  const filtered = rows.filter((r) =>
    `${r.name} ${r.contact_person || ''} ${(r.supplied_categories || []).join(' ')}`
      .toLowerCase()
      .includes(search.trim().toLowerCase())
  );

  const columns = [
    {
      key: 'name',
      label: 'Supplier',
      render: (r) => (
        <div>
          <p className="font-medium text-ivory">{r.name}</p>
          <p className="text-xs text-taupe">{r.contact_person || 'No contact person listed'}</p>
        </div>
      ),
    },
    {
      key: 'contact',
      label: 'Contact',
      render: (r) => (
        <div className="text-xs space-y-0.5">
          <p>{r.phone || '—'}</p>
          <p className="text-taupe">{r.email || '—'}</p>
        </div>
      ),
    },
    {
      key: 'supplied_categories',
      label: 'Materials Supplied',
      render: (r) =>
        (r.supplied_categories || []).length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {r.supplied_categories.map((c) => (
              <StatusBadge key={c} tone="gold">
                {c}
              </StatusBadge>
            ))}
          </div>
        ) : (
          '—'
        ),
    },
    {
      key: 'is_active',
      label: 'Status',
      render: (r) => (
        <StatusBadge tone={r.is_active ? 'success' : 'neutral'}>
          {r.is_active ? 'Active' : 'Inactive'}
        </StatusBadge>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) =>
        canManage ? (
          <div className="flex items-center gap-1.5">
            <Button variant="ghost" size="sm" onClick={() => openEdit(r)} title="Edit supplier">
              <Pencil className="w-4 h-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={async () => {
                await saveSupplier({ is_active: !r.is_active }, r.id);
                load();
              }}
              title="Toggle Active"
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search ingredient, packaging, or decoration suppliers..."
          className="max-w-sm"
        />
        {canManage && (
          <Button onClick={openCreate}>
            <Plus className="w-4 h-4" /> Add Supplier
          </Button>
        )}
      </div>

      <ErrorBanner message={error} onRetry={load} />

      <DataTable
        columns={columns}
        rows={filtered}
        loading={loading}
        emptyTitle="No suppliers recorded"
        emptyDescription="Manage Bite & Bliss ingredient, packaging, and cake decoration suppliers here."
      />

      <Modal open={modalOpen} title={editing ? 'Edit Supplier' : 'Add Bakery Supplier'} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Supplier Name" htmlFor="sup-name" required>
              <Input id="sup-name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
            </FormField>
            <FormField label="Contact Person" htmlFor="sup-person">
              <Input
                id="sup-person"
                value={form.contact_person}
                onChange={(e) => setForm((f) => ({ ...f, contact_person: e.target.value }))}
              />
            </FormField>
            <FormField label="Phone" htmlFor="sup-phone">
              <Input id="sup-phone" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
            </FormField>
            <FormField label="Email" htmlFor="sup-email">
              <Input id="sup-email" type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
            </FormField>
          </div>

          <FormField
            label="Supplied Material Categories"
            htmlFor="sup-cats"
            hint="Comma-separated (e.g., Couverture Chocolate, Dairy & Cream, Luxury Packaging, Cake Toppers)"
          >
            <Input
              id="sup-cats"
              value={form.supplied_categories}
              onChange={(e) => setForm((f) => ({ ...f, supplied_categories: e.target.value }))}
            />
          </FormField>

          <FormField label="Address" htmlFor="sup-addr">
            <Textarea id="sup-addr" rows={2} value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} />
          </FormField>

          <FormField label="Notes" htmlFor="sup-notes">
            <Textarea id="sup-notes" rows={2} value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
          </FormField>

          <Toggle
            id="sup-active"
            label="Active Supplier"
            checked={form.is_active}
            onChange={(val) => setForm((f) => ({ ...f, is_active: val }))}
          />

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Save Changes' : 'Create Supplier'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
