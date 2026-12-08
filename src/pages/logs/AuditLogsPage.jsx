import { useCallback, useEffect, useState } from 'react';
import { fetchAuditLogs } from '../../services/operationsService';
import { ErrorBanner } from '../../components/common/UI';
import { DataTable } from '../../components/tables/DataTable';
import { Input, Select } from '../../components/forms/FormControls';
import { formatDateTime, getErrorMessage } from '../../utils/formatters';

export function AuditLogsPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [entityType, setEntityType] = useState('');
  const [action, setAction] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setRows(await fetchAuditLogs({ entityType, action }));
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load audit logs.'));
    } finally {
      setLoading(false);
    }
  }, [entityType, action]);

  useEffect(() => {
    load();
  }, [load]);

  const columns = [
    { key: 'created_at', label: 'Timestamp', cellClass: 'whitespace-nowrap text-xs text-taupe', render: (r) => formatDateTime(r.created_at) },
    { key: 'action', label: 'Action', cellClass: 'font-medium text-gold-light' },
    { key: 'entity_type', label: 'Entity' },
    {
      key: 'actor',
      label: 'Actor',
      render: (r) => r.actor?.full_name || r.actor?.email || 'System',
    },
    {
      key: 'after_data',
      label: 'Metadata Snapshot',
      render: (r) =>
        r.after_data ? (
          <code className="text-xs text-cream break-all">{JSON.stringify(r.after_data)}</code>
        ) : (
          '—'
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="rounded-xl bg-charcoal border border-gold-border/70 p-4 text-xs text-cream">
        Audit records are strictly immutable in PostgreSQL (read-only for Admin; no client-side UPDATE or DELETE allowed).
      </div>

      <div className="flex flex-wrap gap-3">
        <Select value={entityType} onChange={(e) => setEntityType(e.target.value)} className="w-48">
          <option value="">All Entities</option>
          <option value="products">Products</option>
          <option value="categories">Categories</option>
          <option value="suppliers">Suppliers</option>
          <option value="inventory_items">Inventory</option>
          <option value="orders">Orders</option>
          <option value="coupons">Coupons</option>
          <option value="banners">Banners</option>
          <option value="profiles">Staff / Roles</option>
          <option value="business_settings">Business Settings</option>
          <option value="tax_configurations">Tax Settings</option>
        </Select>
        <Input
          value={action}
          onChange={(e) => setAction(e.target.value)}
          placeholder="Filter by action (e.g. product.updated)..."
          className="max-w-xs"
        />
      </div>

      <ErrorBanner message={error} onRetry={load} />

      <DataTable
        columns={columns}
        rows={rows}
        loading={loading}
        emptyTitle="No audit logs yet"
        emptyDescription="Administrative actions will be recorded here automatically."
      />
    </div>
  );
}
