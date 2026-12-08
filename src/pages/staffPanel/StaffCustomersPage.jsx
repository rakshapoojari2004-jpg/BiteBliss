import { useCallback, useEffect, useState } from 'react';
import { Eye } from 'lucide-react';
import { fetchCustomerDetail, fetchCustomers } from '../../services/commerceService';
import { Button, ErrorBanner, Modal, StatusBadge } from '../../components/common/UI';
import { Input } from '../../components/forms/FormControls';
import { DataTable } from '../../components/tables/DataTable';
import { formatDate, getErrorMessage } from '../../utils/formatters';

export function StaffCustomersPage() {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [detail, setDetail] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setCustomers(await fetchCustomers(search));
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load customer records.'));
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    document.title = 'Staff Customer Lookup — Bite & Bliss';
    load();
  }, [load]);

  const openDetail = async (id) => {
    try {
      setDetail(await fetchCustomerDetail(id));
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const columns = [
    {
      key: 'full_name',
      label: 'Customer',
      render: (c) => (
        <div>
          <p className="font-medium text-ivory">{c.full_name}</p>
          <p className="text-xs text-taupe">{c.email || '—'}</p>
        </div>
      ),
    },
    { key: 'phone', label: 'Phone', render: (c) => c.phone || '—' },
    {
      key: 'is_active',
      label: 'Status',
      render: (c) => <StatusBadge tone={c.is_active ? 'success' : 'danger'}>{c.is_active ? 'Active' : 'Inactive'}</StatusBadge>,
    },
    { key: 'created_at', label: 'Joined', render: (c) => formatDate(c.created_at) },
    {
      key: 'actions',
      label: '',
      render: (c) => (
        <Button variant="ghost" size="sm" onClick={() => openDetail(c.id)}>
          <Eye className="w-4 h-4" /> View
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="rounded-xl bg-charcoal border border-gold-border/70 p-4 text-xs text-cream">
        Read-only customer lookup for order verification and delivery coordination. Account deactivation remains restricted to Admin.
      </div>

      <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search customer name, email, or phone..." className="max-w-sm" />

      <ErrorBanner message={error} onRetry={load} />

      <DataTable
        columns={columns}
        rows={customers}
        loading={loading}
        emptyTitle="No customers found"
        emptyDescription="Registered customers will appear here."
      />

      <Modal open={Boolean(detail)} title={`Customer — ${detail?.full_name || ''}`} onClose={() => setDetail(null)}>
        {detail && (
          <div className="space-y-4 text-sm">
            <div className="rounded-lg bg-midnight border border-gold-border/60 p-4 space-y-1">
              <p className="text-ivory">{detail.email || 'No email'}</p>
              <p className="text-cream">{detail.phone || 'No phone'}</p>
            </div>
            <div>
              <h3 className="font-serif text-lg text-gold-light mb-2">Saved Addresses</h3>
              {(detail.customer_addresses || []).length === 0 ? (
                <p className="text-xs text-taupe">No saved addresses.</p>
              ) : (
                <div className="space-y-2 text-xs">
                  {detail.customer_addresses.map((a) => (
                    <div key={a.id} className="rounded bg-midnight border border-gold-border/50 p-3">
                      <p className="font-medium text-ivory">{a.label} — {a.recipient_name}</p>
                      <p className="text-cream">{a.address_line_1}, {a.city}, {a.state} — {a.postal_code}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
