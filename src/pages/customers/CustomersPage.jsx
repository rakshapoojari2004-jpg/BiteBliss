import { useCallback, useEffect, useState } from 'react';
import { Eye } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { fetchCustomerDetail, fetchCustomers, updateCustomerRecord } from '../../services/commerceService';
import { Button, ErrorBanner, Modal, StatusBadge } from '../../components/common/UI';
import { DataTable } from '../../components/tables/DataTable';
import { FormField, Input, Textarea, Toggle } from '../../components/forms/FormControls';
import { formatCurrency, formatDate, getErrorMessage } from '../../utils/formatters';

export function CustomersPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('customers.manage');
  const toast = useToast();

  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [detail, setDetail] = useState(null);
  const [notes, setNotes] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setCustomers(await fetchCustomers(search));
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load customers.'));
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    load();
  }, [load]);

  const openDetail = async (id) => {
    try {
      const data = await fetchCustomerDetail(id);
      setDetail(data);
      setNotes(data.notes || '');
      setIsActive(Boolean(data.is_active));
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleSaveCustomer = async () => {
    if (!detail) return;
    setSaving(true);
    try {
      await updateCustomerRecord(detail.id, { notes: notes.trim() || null, is_active: isActive });
      toast.success('Customer record updated.');
      setDetail(null);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      key: 'full_name',
      label: 'Customer',
      render: (c) => (
        <div>
          <p className="font-medium text-ivory">{c.full_name}</p>
          <p className="text-xs text-taupe">{c.email || 'No email'}</p>
        </div>
      ),
    },
    { key: 'phone', label: 'Phone', render: (c) => c.phone || '—' },
    {
      key: 'orders',
      label: 'Orders',
      cellClass: 'tabular-nums',
      render: (c) => (c.orders || []).length,
    },
    {
      key: 'is_active',
      label: 'Status',
      render: (c) => (
        <StatusBadge tone={c.is_active ? 'success' : 'danger'}>
          {c.is_active ? 'Active' : 'Inactive'}
        </StatusBadge>
      ),
    },
    { key: 'created_at', label: 'Joined', render: (c) => formatDate(c.created_at) },
    {
      key: 'actions',
      label: '',
      render: (c) => (
        <Button variant="ghost" size="sm" onClick={() => openDetail(c.id)}>
          <Eye className="w-4 h-4" /> Details
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <Input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search customers by name, email, or phone..."
        className="max-w-sm"
      />

      <ErrorBanner message={error} onRetry={load} />

      <DataTable
        columns={columns}
        rows={customers}
        loading={loading}
        emptyTitle="No customers yet"
        emptyDescription="Customer records will populate when customers register or place orders."
      />

      <Modal open={Boolean(detail)} title={`Customer — ${detail?.full_name || ''}`} onClose={() => setDetail(null)}>
        {detail && (
          <div className="space-y-5 text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg bg-midnight p-4 border border-gold-border/60">
              <div>
                <p className="text-xs text-taupe">Email</p>
                <p className="text-ivory">{detail.email || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-taupe">Phone</p>
                <p className="text-ivory">{detail.phone || '—'}</p>
              </div>
            </div>

            <div>
              <h4 className="font-serif text-lg text-gold-light mb-2">Saved Addresses</h4>
              {(detail.customer_addresses || []).length === 0 ? (
                <p className="text-xs text-taupe">No saved addresses.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {detail.customer_addresses.map((addr) => (
                    <div key={addr.id} className="rounded-lg bg-midnight border border-gold-border/60 p-3 text-xs space-y-0.5">
                      <p className="font-semibold text-ivory">
                        {addr.label} {addr.is_default && <span className="text-gold">(Default)</span>}
                      </p>
                      <p>{addr.recipient_name} • {addr.phone}</p>
                      <p className="text-cream">{addr.address_line_1}</p>
                      {addr.address_line_2 && <p className="text-cream">{addr.address_line_2}</p>}
                      <p className="text-taupe">
                        {addr.city}, {addr.state} — {addr.postal_code}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="font-serif text-lg text-gold-light mb-2">Order History</h4>
              {(detail.orders || []).length === 0 ? (
                <p className="text-xs text-taupe">No orders placed yet.</p>
              ) : (
                <ul className="divide-y divide-gold-border/40 text-xs">
                  {detail.orders.map((o) => (
                    <li key={o.id} className="py-2 flex justify-between">
                      <span>{o.order_number} ({o.order_status})</span>
                      <span className="tabular-nums text-gold-light">{formatCurrency(o.total_amount)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {canManage && (
              <div className="space-y-3 pt-3 border-t border-gold-border/60">
                <Toggle id="cust-active" label="Active Customer Account" checked={isActive} onChange={setIsActive} />
                <FormField label="Admin Notes" htmlFor="cust-notes">
                  <Textarea id="cust-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
                </FormField>
                <div className="flex justify-end gap-3">
                  <Button variant="secondary" onClick={() => setDetail(null)}>
                    Close
                  </Button>
                  <Button onClick={handleSaveCustomer} loading={saving}>
                    Save Customer
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
